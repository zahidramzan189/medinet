"""Text normalisation for medicine names, generics and strengths."""
import re
import unicodedata

# Generic-name synonyms (international ↔ local usage). Values map to a canonical form.
INGREDIENT_SYNONYMS: dict[str, str] = {
    "acetaminophen": "paracetamol",
    "apap": "paracetamol",
    "salbutamol": "salbutamol",
    "albuterol": "salbutamol",
    "amoxycillin": "amoxicillin",
    "co-amoxiclav": "amoxicillin clavulanic acid",
    "coamoxiclav": "amoxicillin clavulanic acid",
    "clavulanate": "clavulanic acid",
    "vitamin c": "ascorbic acid",
    "vit c": "ascorbic acid",
    "vitamin d3": "cholecalciferol",
    "vit d3": "cholecalciferol",
    "frusemide": "furosemide",
    "glibenclamide": "glyburide",
    "adrenaline": "epinephrine",
}

DOSAGE_FORM_ALIASES: dict[str, str] = {
    "tab": "tablet", "tabs": "tablet", "tablets": "tablet",
    "cap": "capsule", "caps": "capsule", "capsules": "capsule",
    "syp": "syrup", "susp": "suspension", "inj": "injection",
    "oint": "ointment", "gtt": "drops", "eye drops": "drops",
}

_STRENGTH_RE = re.compile(r"(\d+(?:\.\d+)?)\s*(mg|mcg|µg|ug|g|ml|iu|%)(?:\s*/\s*(\d+(?:\.\d+)?)\s*(ml|g|mg))?", re.I)


def strip_accents(s: str) -> str:
    return "".join(c for c in unicodedata.normalize("NFKD", s) if not unicodedata.combining(c))


def normalize(text: str) -> str:
    """Lowercase, remove accents/punctuation, separate number-unit pairs, collapse whitespace."""
    s = strip_accents(text or "").lower()
    s = s.replace("µ", "u")
    s = re.sub(r"(\d)([a-z%])", r"\1 \2", s)        # 500mg -> 500 mg
    s = re.sub(r"([a-z])(\d)", r"\1 \2", s)          # panadol500 -> panadol 500
    s = re.sub(r"[^a-z0-9%./+\- ]+", " ", s)
    s = re.sub(r"\s+", " ", s).strip()
    return s


def canonical_ingredient(name: str) -> str:
    n = normalize(name)
    return INGREDIENT_SYNONYMS.get(n, n)


def apply_synonyms(query: str) -> str:
    q = normalize(query)
    for k in sorted(INGREDIENT_SYNONYMS, key=len, reverse=True):
        q = re.sub(rf"\b{re.escape(k)}\b", INGREDIENT_SYNONYMS[k], q)
    return q


def normalize_strength(strength: str) -> str:
    """'500mg' / '500 MG' / '0.5 g' -> '500 mg'; '250mg/5ml' -> '250 mg/5 ml'."""
    m = _STRENGTH_RE.search(strength or "")
    if not m:
        return normalize(strength)
    val, unit, val2, unit2 = m.groups()
    unit = unit.lower().replace("µg", "mcg").replace("ug", "mcg")
    v = float(val)
    if unit == "g" and not val2:
        v, unit = v * 1000, "mg"
    out = f"{v:g} {unit}"
    if val2:
        out += f"/{float(val2):g} {unit2.lower()}"
    return out


def extract_strength(query: str) -> str | None:
    m = _STRENGTH_RE.search(query or "")
    return normalize_strength(m.group(0)) if m else None


def remove_strength(query: str) -> str:
    return re.sub(r"\s+", " ", _STRENGTH_RE.sub(" ", normalize(query))).strip()


def normalize_dosage_form(form: str) -> str:
    f = normalize(form)
    return DOSAGE_FORM_ALIASES.get(f, f)
