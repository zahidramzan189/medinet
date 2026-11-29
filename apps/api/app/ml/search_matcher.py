"""Intelligent medicine search.

Combines:
  * normalisation + synonym expansion (acetaminophen -> paracetamol, 500mg -> 500 mg)
  * character n-gram TF-IDF cosine similarity (robust to typos: "panadool", "amoxcilin")
  * token-level fuzzy ratio (difflib) for short brand names
  * exact / prefix boosts and strength matching

Only records flagged `is_verified` are indexed, so search never surfaces unverified products.
"""
from __future__ import annotations

from dataclasses import dataclass, field
from difflib import SequenceMatcher, get_close_matches

import numpy as np
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.metrics.pairwise import linear_kernel

from app.ml.text import (
    apply_synonyms,
    canonical_ingredient,
    extract_strength,
    normalize,
    normalize_strength,
    remove_strength,
)

FIELD_WEIGHTS = {"brand": 1.0, "generic": 0.95, "ingredient": 0.9, "manufacturer": 0.6, "category": 0.55}


@dataclass
class CatalogRecord:
    id: int
    brand_name: str
    generic_name: str
    strength: str
    dosage_form: str
    manufacturer: str
    category: str | None = None
    ingredients: list[str] = field(default_factory=list)
    is_verified: bool = True


@dataclass
class Match:
    id: int
    score: float
    reason: str
    strength_match: bool | None


class MedicineSearchIndex:
    def __init__(self, records: list[CatalogRecord], min_score: float = 0.35):
        self.records = [r for r in records if r.is_verified]
        self.min_score = min_score
        self._fields: dict[str, list[str]] = {k: [] for k in FIELD_WEIGHTS}
        for r in self.records:
            self._fields["brand"].append(normalize(r.brand_name))
            self._fields["generic"].append(canonical_ingredient(r.generic_name))
            self._fields["ingredient"].append(" ".join(canonical_ingredient(i) for i in r.ingredients))
            self._fields["manufacturer"].append(normalize(r.manufacturer))
            self._fields["category"].append(normalize(r.category or ""))
        corpus = [t for col in self._fields.values() for t in col if t] or ["empty"]
        self.vectorizer = TfidfVectorizer(analyzer="char_wb", ngram_range=(2, 4), min_df=1, sublinear_tf=True)
        self.vectorizer.fit(corpus)
        self._matrices = {k: self.vectorizer.transform([t or " " for t in v]) for k, v in self._fields.items()} if self.records else {}
        self._vocab = sorted({w for k in ("brand", "generic", "ingredient") for t in self._fields[k] for w in t.split() if len(w) > 2})

    def __len__(self) -> int:
        return len(self.records)

    @staticmethod
    def _token_fuzzy(q: str, text: str) -> float:
        if not q or not text:
            return 0.0
        qt, tt = q.split(), text.split()
        best = [max(SequenceMatcher(None, a, b).ratio() for b in tt) for a in qt]
        return float(np.mean(best))

    def did_you_mean(self, query: str) -> str | None:
        words = remove_strength(apply_synonyms(query)).split()
        fixed, changed = [], False
        for w in words:
            if w in self._vocab or len(w) <= 2:
                fixed.append(w)
                continue
            m = get_close_matches(w, self._vocab, n=1, cutoff=0.75)
            if m:
                fixed.append(m[0])
                changed = True
            else:
                fixed.append(w)
        return " ".join(fixed) if changed else None

    def search(self, query: str, limit: int = 20) -> list[Match]:
        if not self.records or not query or not query.strip():
            return []
        q_full = apply_synonyms(query)
        q_strength = extract_strength(query)
        q_name = remove_strength(q_full) or q_full
        qv = self.vectorizer.transform([q_name])

        scores = np.zeros(len(self.records))
        reasons = np.array(["brand"] * len(self.records), dtype=object)
        for fname, weight in FIELD_WEIGHTS.items():
            sims = linear_kernel(qv, self._matrices[fname]).ravel() * weight
            better = sims > scores
            scores = np.where(better, sims, scores)
            reasons = np.where(better, fname, reasons)

        results: list[Match] = []
        for idx in np.argsort(-scores)[: max(limit * 4, 40)]:
            r = self.records[idx]
            s = float(scores[idx])
            field_text = self._fields[reasons[idx]][idx]
            fuzzy = self._token_fuzzy(q_name, field_text)
            s = 0.6 * s + 0.4 * fuzzy * FIELD_WEIGHTS[reasons[idx]]
            if field_text == q_name:
                s += 0.35
            elif field_text.startswith(q_name) and len(q_name) >= 3:
                s += 0.2
            strength_match = None
            if q_strength:
                strength_match = normalize_strength(r.strength) == q_strength
                s += 0.15 if strength_match else -0.1
            if s >= self.min_score:
                reason = {
                    "brand": "Brand name match",
                    "generic": "Generic name match",
                    "ingredient": "Active ingredient match",
                    "manufacturer": "Manufacturer match",
                    "category": "Category match",
                }[reasons[idx]]
                if fuzzy < 0.9 and field_text != q_name:
                    reason += " (approximate spelling)"
                results.append(Match(id=r.id, score=round(min(s, 1.5), 4), reason=reason, strength_match=strength_match))
        results.sort(key=lambda m: (-(m.strength_match is True), -m.score))
        return results[:limit]
