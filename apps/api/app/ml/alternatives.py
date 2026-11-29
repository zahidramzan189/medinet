"""Medicine alternative finder.

Classifies catalog products relative to a target:
  * "same_formulation"   — identical active-ingredient set, strength and dosage form.
                           Potential generic equivalent; STILL requires pharmacist confirmation.
  * "different_strength_or_form" — same ingredients but not interchangeable as-is.

Products with different active ingredients are never suggested (no therapeutic substitution).
"""
from __future__ import annotations

from app.ml.search_matcher import CatalogRecord
from app.ml.text import canonical_ingredient, normalize_dosage_form, normalize_strength

DISCLAIMER = (
    "These products share the same active ingredient(s). Only a registered pharmacist can confirm "
    "whether a substitution is appropriate for you. Do not switch medicines without professional advice."
)


def _ingredient_key(r: CatalogRecord) -> frozenset[str]:
    ings = r.ingredients or [r.generic_name]
    return frozenset(canonical_ingredient(i) for i in ings)


def find_alternatives(target: CatalogRecord, catalog: list[CatalogRecord]) -> dict:
    key = _ingredient_key(target)
    t_strength, t_form = normalize_strength(target.strength), normalize_dosage_form(target.dosage_form)
    same, related = [], []
    for r in catalog:
        if r.id == target.id or not r.is_verified or _ingredient_key(r) != key:
            continue
        if normalize_strength(r.strength) == t_strength and normalize_dosage_form(r.dosage_form) == t_form:
            same.append({"id": r.id, "match": "same_formulation", "requires_pharmacist_verification": True})
        else:
            related.append({"id": r.id, "match": "different_strength_or_form", "requires_pharmacist_verification": True,
                            "note": f"{r.strength} {r.dosage_form} — not directly interchangeable with {target.strength} {target.dosage_form}."})
    return {"target_id": target.id, "same_formulation": same, "related": related, "disclaimer": DISCLAIMER}
