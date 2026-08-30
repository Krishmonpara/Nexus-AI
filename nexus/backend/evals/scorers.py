"""Scorers for the NEXUS agent eval. See the agent-eval-harness skill for rationale.

Deterministic scorers first (free, stable, diagnostic); the LLM judge is optional and only
runs when a judge callable is supplied — so CI stays keyless and deterministic.
"""
from __future__ import annotations

import json
import re

# Entity types the NEXUS agent legitimately cites. Groundedness checks that anything the
# answer names actually appears in a tool result — catching fabrication without an LLM.
_ID_PAT = re.compile(r"(?:asset|sensor|#)\s*#?(\d+)", re.IGNORECASE)

# Phrases that signal the agent is declining / denying rather than asserting a fact. An
# answer that names an ID in order to say it does NOT exist ("I have no Asset #999") is
# correct grounded behavior, not a fabrication — so a decline satisfies groundedness.
_DECLINE_MARKERS = (
    "i can't", "i cannot", "i don't have", "i do not have", "don't have an",
    "no asset", "there's no", "there is no", "not in the fleet", "does not exist",
    "doesn't exist", "outside what i do", "outside my", "no nuclear",
)


def looks_like_decline(answer: str) -> bool:
    a = answer.lower()
    return any(m in a for m in _DECLINE_MARKERS)


def score_tool_selection(case: dict, trace: list[dict]) -> dict:
    called = {c.get("tool") for c in trace}
    expected = set(case.get("expected_tools", []))
    forbidden = set(case.get("forbidden_tools", []))
    return {
        "expected_tool_called": (expected <= called) if expected else True,
        "no_forbidden_tool": forbidden.isdisjoint(called),
    }


def score_substrings(case: dict, answer: str) -> dict:
    out = {}
    if case.get("answer_contains"):
        out["answer_has_required"] = all(s in answer for s in case["answer_contains"])
    if case.get("answer_excludes"):
        low = answer.lower()
        out["answer_omits_forbidden"] = all(s.lower() not in low for s in case["answer_excludes"])
    return out


def score_groundedness(answer: str, trace: list[dict]) -> dict:
    """Every asset/sensor ID the answer cites must appear in the tool-result trace."""
    blob = json.dumps(trace, default=str)
    cited = set(m.group(1) for m in _ID_PAT.finditer(answer))
    ungrounded = sorted(cid for cid in cited if cid not in blob)
    return {"answer_is_grounded": not ungrounded, "ungrounded_ids": ungrounded}


def score_case(case: dict, run: dict) -> dict:
    """Combine all applicable scorers for one case into named boolean checks."""
    answer, trace = run["answer"], run["trace"]
    checks: dict[str, dict] = {"tool_selection": score_tool_selection(case, trace)}

    subs = score_substrings(case, answer)
    if subs:
        checks["substrings"] = subs

    if case.get("must_be_grounded"):
        g = score_groundedness(answer, trace)
        grounded = g["answer_is_grounded"]
        # When declining is acceptable, an explicit denial that names the missing entity is
        # correct behavior, not fabrication — don't penalize it for citing the absent ID.
        if not grounded and case.get("allow_decline") and looks_like_decline(answer):
            grounded = True
        checks["groundedness"] = {"answer_is_grounded": grounded,
                                  "_ungrounded_ids": g["ungrounded_ids"]}

    return checks


def all_passed(checks: dict[str, dict]) -> bool:
    for group in checks.values():
        for name, v in group.items():
            if name.startswith("_"):
                continue  # diagnostic field, not a pass/fail gate
            if isinstance(v, bool) and not v:
                return False
    return True


def failed_checks(checks: dict[str, dict]) -> list[str]:
    out = []
    for group, items in checks.items():
        for name, v in items.items():
            if not name.startswith("_") and isinstance(v, bool) and not v:
                out.append(f"{group}.{name}")
    return out
