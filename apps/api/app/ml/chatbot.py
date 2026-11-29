"""MediNet assistant: navigation / search / reservation help. Never diagnoses or prescribes.

Engine: TF-IDF (char n-grams) + logistic-regression intent classifier trained on curated utterances,
with a keyword fallback so the assistant keeps working even if scikit-learn is missing or fails.
Live data (stock, prices, nearest pharmacies, the user's reservations) is added in app/api/v1/ai.py.
Optional: an OpenAI-compatible LLM (LLM_API_URL / LLM_API_KEY / LLM_MODEL) for phrasing, behind the same safety gate.
"""
from __future__ import annotations

import logging
import re
from dataclasses import dataclass, field

from app.ml.text import normalize

log = logging.getLogger("medinet.chatbot")

TRAINING: dict[str, list[str]] = {
    "greeting": ["hi", "hello", "hey there", "assalam o alaikum", "aoa", "good morning", "salam", "good evening", "hola"],
    "thanks": ["thank you", "thanks a lot", "shukriya", "great thanks", "that helped", "jazakallah", "ok thanks"],
    "search_medicine": [
        "find panadol", "where can i get augmentin", "search for amoxicillin", "is brufen available",
        "i need insulin", "look up paracetamol 500mg", "do you have ventolin inhaler", "check availability of risek",
        "find medicine", "medicine search", "who has calpol syrup in stock", "panadol kahan milegi", "mujhe augmentin chahiye",
        "dawai dhoondo", "is flagyl in stock", "availability of disprin", "augmentin 625", "search medicine near me",
    ],
    "find_pharmacy": [
        "pharmacy near me", "nearest pharmacy", "open pharmacies nearby", "show pharmacies on map", "medical store near me",
        "24 hour pharmacy", "find a chemist close to me", "pharmacies in lahore", "qareeb pharmacy", "closest medical store",
        "which pharmacy is open now", "pharmacy with delivery",
    ],
    "reservation_help": [
        "how do i reserve medicine", "how to make a reservation", "reserve a medicine", "book medicine for pickup",
        "how long is my reservation held", "how does reservation work", "can i order medicine", "home delivery of medicine",
    ],
    "my_reservations": [
        "where is my reservation", "track my reservation", "reservation status", "my orders", "my bookings",
        "is my reservation ready", "status of my order", "show my reservations",
    ],
    "cancel_reservation": ["cancel my reservation", "i want to cancel", "how to cancel booking", "remove my reservation", "cancel order"],
    "prescription_faq": [
        "do i need a prescription", "prescription required", "how to upload prescription",
        "why does it need prescription", "can i reserve antibiotics without prescription", "nuskha upload",
    ],
    "account_help": [
        "reset my password", "forgot password", "change my email", "verify my email", "update profile",
        "delete my account", "login problem", "cant sign in", "verification email not received", "did not get email",
        "change my location", "update my address",
    ],
    "pharmacy_registration": [
        "register my pharmacy", "how to list my pharmacy", "pharmacy owner sign up", "add my store",
        "pharmacy verification", "why is my pharmacy pending", "upload licence", "pharmacy approval",
    ],
    "pharmacy_ops": [
        "how do i add stock", "add medicine to inventory", "update stock", "low stock items", "expiring batches",
        "process reservation", "confirm a reservation", "add staff member", "inventory management",
    ],
    "price_compare": ["cheapest panadol", "compare prices", "lowest price for augmentin", "price comparison", "price of panadol", "how much is brufen"],
    "medical_advice": [
        "what should i take for fever", "which medicine for headache", "is it safe to take two tablets",
        "dose for my child", "can i take this with alcohol", "what is the dosage", "prescribe me something",
        "diagnose my symptoms", "what antibiotic should i use", "bukhar ki dawai batao",
    ],
}

KEYWORDS: dict[str, tuple[str, ...]] = {
    "cancel_reservation": ("cancel",),
    "pharmacy_registration": ("register my pharmacy", "list my pharmacy", "licence", "license", "pending approval", "my pharmacy pending"),
    "my_reservations": ("my reservation", "my order", "my booking", "track"),
    "reservation_help": ("reserve", "reservation", "booking", "delivery"),
    "price_compare": ("cheap", "price", "cost", "compare", "lowest"),
    "find_pharmacy": ("pharmacy", "pharmacies", "chemist", "medical store", "near me", "nearby", "nearest"),
    "prescription_faq": ("prescription", "nuskha"),
    "account_help": ("password", "login", "sign in", "verify", "email", "account", "profile"),
    "pharmacy_ops": ("stock", "inventory", "batch", "staff"),
    "greeting": ("hello", "hi", "salam", "aoa", "hey"),
    "thanks": ("thank", "shukriya", "jazak"),
}

EMERGENCY_RE = re.compile(r"\b(chest pain|can'?t breathe|cannot breathe|unconscious|overdose|suicid|severe bleeding|stroke|heart attack|poison|seizure)", re.I)
ADVICE_RE = re.compile(
    r"\b(dose|dosage|should i take|safe to take|prescribe|diagnos|side effects?|treat(ment)? for|cure|"
    r"how (much|many) (tablets?|pills?|capsules?|mg|ml|times|spoons?) (should|can|do)|medicine for (my )?(fever|pain|headache|cough|cold|flu|bp)|"
    r"which (medicine|tablet|antibiotic) (for|should))\b", re.I)
SEARCH_PREFIX = re.compile(
    r"^(please\s+)?(can you\s+)?(find|search( for)?|look ?up|where can i (get|buy|find)|where is|is|do you have|check( availability( of)?)?|"
    r"i need|i want|who has|availability of|price of|how much is|cheapest|lowest price (for|of)?|compare prices? (for|of)?)\s+", re.I)
STOP_TAIL = re.compile(r"\b(available|availability|in stock|stock|near me|nearby|please|kahan milegi|kahan milay gi|chahiye|price|cost|today|now)\b", re.I)


@dataclass
class Reply:
    reply: str
    intent: str
    suggestions: list[str] = field(default_factory=list)
    links: list[dict] = field(default_factory=list)
    source: str = "rules"
    cards: list[dict] = field(default_factory=list)  # structured results (medicines / pharmacies) for the widget


class MediNetAssistant:
    def __init__(self):
        self.clf = None
        try:
            from sklearn.feature_extraction.text import TfidfVectorizer
            from sklearn.linear_model import LogisticRegression
            from sklearn.pipeline import make_pipeline

            X, y = [], []
            for intent, utts in TRAINING.items():
                for u in utts:
                    X.append(normalize(u))
                    y.append(intent)
            clf = make_pipeline(TfidfVectorizer(analyzer="char_wb", ngram_range=(2, 4), sublinear_tf=True),
                                LogisticRegression(max_iter=3000, C=10.0))
            clf.fit(X, y)
            self.clf = clf
        except Exception:  # pragma: no cover - keyword fallback keeps the assistant alive
            log.warning("Intent classifier unavailable; using keyword matching", exc_info=True)

    @staticmethod
    def _keyword_intent(n: str) -> str | None:
        for intent, words in KEYWORDS.items():
            if any(re.search(rf"\b{re.escape(w)}\b", n) for w in words):
                return intent
        return None

    def classify(self, text: str) -> tuple[str, float]:
        if EMERGENCY_RE.search(text):
            return "emergency", 1.0
        if ADVICE_RE.search(text):
            return "medical_advice", 1.0
        n = normalize(text)
        kw = self._keyword_intent(n)
        if self.clf is not None:
            try:
                probs = self.clf.predict_proba([n])[0]
                i = int(probs.argmax())
                intent, conf = str(self.clf.classes_[i]), float(probs[i])
                # Strong keyword evidence wins over a weak model guess (cancel/track are easy to confuse).
                if kw and conf < 0.45 and kw != intent:
                    return kw, 0.5
                return intent, conf
            except Exception:  # pragma: no cover
                log.warning("Classifier failed", exc_info=True)
        if kw:
            return kw, 0.6
        if SEARCH_PREFIX.match(text.strip()):
            return "search_medicine", 0.6
        # A short unknown phrase is most likely a medicine name ("panadol", "augmentin 625").
        return ("search_medicine", 0.4) if len(n.split()) <= 3 else ("fallback", 0.0)

    @staticmethod
    def extract_medicine(text: str) -> str | None:
        t = SEARCH_PREFIX.sub("", text.strip()).strip(" ?.!")
        t = STOP_TAIL.sub("", t)
        t = re.sub(r"\b(in|at|for|of)\s*$", "", t.strip(), flags=re.I)
        t = re.sub(r"\s+", " ", t).strip(" ,.?!")
        bad = {"medicine", "medicines", "a medicine", "dawai", "dawa", "", "it", "this"}
        return t if 2 <= len(t) <= 60 and t.lower() not in bad else None

    def respond(self, text: str, role: str | None = None) -> Reply:
        intent, conf = self.classify(text)
        if intent == "emergency":
            return Reply("This sounds like it could be an emergency. Please call 1122 (Rescue) or go to the nearest hospital emergency department now. MediNet can't help with urgent medical situations.", intent)
        if intent == "medical_advice":
            return Reply("I can't give medical advice, diagnoses or dosing guidance. Please ask a doctor or the pharmacist — they can advise you safely. I can help you find a medicine your doctor prescribed or a pharmacy near you.",
                         intent, ["Pharmacies near me", "Search for a medicine"])
        if intent == "fallback" or conf < 0.2:
            return Reply("I can search medicines, find nearby pharmacies, compare prices and help with reservations. Try typing a medicine name like “Panadol”.", "fallback",
                         ["Search for a medicine", "Pharmacies near me", "Track my reservation"])
        if intent in ("search_medicine", "price_compare"):
            med = self.extract_medicine(text)
            if med:
                return Reply(f"Searching verified pharmacies for “{med}”.", intent, links=[{"label": f"See all results for {med}", "href": f"/customer/search/results?q={med}"}])
            return Reply("Tell me the medicine name (brand or generic) and I'll check live stock at verified pharmacies.", intent, ["Panadol 500mg", "Augmentin 625mg", "Amoxicillin"])

        home = {"pharmacist": "/pharmacy", "admin": "/admin", "delivery": "/delivery", "analyst": "/analyst"}.get(role or "", "/customer")
        settings_href = f"{home}/settings" if role in (None, "customer", "pharmacist", "admin") else f"{home}/profile"
        canned: dict[str, tuple[str, list[str], list[dict]]] = {
            "greeting": ("Hello! I'm the MediNet assistant. I can find medicines in stock, show nearby pharmacies and help with reservations.", ["Search for a medicine", "Pharmacies near me"], []),
            "thanks": ("You're welcome! Anything else I can help with?", ["Search for a medicine"], []),
            "find_pharmacy": ("Here are verified pharmacies. Allow location access (or pick your city) to sort them by distance.", ["Pharmacies with delivery", "Open 24 hours"], [{"label": "Pharmacy map", "href": "/customer/pharmacies"}]),
            "reservation_help": ("Search a medicine, choose a pharmacy, pick a quantity and press Reserve. The pharmacy confirms it, then you collect it (or get it delivered) within the hold window.", ["Search for a medicine", "Track my reservation"], [{"label": "My reservations", "href": "/customer/reservations"}]),
            "my_reservations": ("You can track every reservation from My Reservations. Sign in to see your latest status here.", [], [{"label": "My reservations", "href": "/customer/reservations"}]),
            "cancel_reservation": ("Open the reservation in My Reservations and choose Cancel. Held stock is released immediately.", [], [{"label": "My reservations", "href": "/customer/reservations"}]),
            "prescription_faq": ("Prescription-only medicines can be reserved, but the pharmacist must check a valid prescription before handing them over. You can upload it on the reservation page.", [], []),
            "account_help": ("Reset your password from the login page. If a verification email didn't arrive, check Spam/Promotions, then use “Resend verification email”. You can update your details and location in Settings.", [],
                             [{"label": "Resend verification", "href": "/verify-email"}, {"label": "Forgot password", "href": "/forgot-password"}, {"label": "Settings", "href": settings_href}]),
            "pharmacy_registration": ("Pharmacy owners register with their drug sale licence and pharmacist registration, verify their email, then upload documents. An administrator reviews them before inventory goes live.", [],
                                      [{"label": "Register pharmacy", "href": "/register/pharmacy"}, {"label": "Registration status", "href": "/pharmacy/registration-status"}]),
            "pharmacy_ops": ("From the pharmacy dashboard you can add medicines to inventory, receive stock batches, watch low-stock and expiring items, and confirm reservations.", [],
                             [{"label": "Inventory", "href": "/pharmacy/inventory"}, {"label": "Add medicine", "href": "/pharmacy/inventory/new"}, {"label": "Reservations", "href": "/pharmacy/reservations"}]),
        }
        msg, sugg, links = canned.get(intent, canned["greeting"])
        return Reply(msg, intent, sugg, links)


_assistant: MediNetAssistant | None = None


def get_assistant() -> MediNetAssistant:
    global _assistant
    if _assistant is None:
        _assistant = MediNetAssistant()
    return _assistant
