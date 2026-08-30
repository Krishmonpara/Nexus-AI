"""NEXUS agent eval runner.

Modes (via MODE env var):
  * replay  — read agent I/O from cassettes. No API key, no DB, deterministic. Used in CI.
  * record  — run the live agent, save each response to a cassette (needs key + seeded DB).
  * live    — run the live agent without persisting cassettes.

Cassette dir via CASSETTE_DIR env (default: cassettes). Each run captures the tool-call
trace, token/cost/latency, runs the scorers, and writes one results JSON.

  MODE=replay CASSETTE_DIR=cassettes/after python eval_runner.py \
      --dataset golden.jsonl --model claude-opus-4-8 --out runs/after.json
"""
from __future__ import annotations

import argparse
import hashlib
import json
import os
import time
from pathlib import Path

import scorers

HERE = Path(__file__).resolve().parent
MODE = os.environ.get("MODE", "replay")
CASSETTE_DIR = Path(os.environ.get("CASSETTE_DIR", HERE / "cassettes"))

# USD per 1M tokens — mirrors app/services/ai_service.py::_PRICES.
PRICES = {
    "claude-opus-4-8":            {"in": 5.00, "out": 25.00},
    "claude-sonnet-5":            {"in": 3.00, "out": 15.00},
    "claude-haiku-4-5-20251001":  {"in": 1.00, "out": 5.00},
}


def cassette_path(model: str, prompt: str) -> Path:
    key = hashlib.sha256(f"{model}:{prompt}".encode()).hexdigest()[:16]
    return CASSETTE_DIR / f"{key}.json"


def estimate_cost(model: str, usage: dict) -> float:
    p = PRICES.get(model, {"in": 0.0, "out": 0.0})
    return round((usage.get("input_tokens", 0) * p["in"]
                  + usage.get("output_tokens", 0) * p["out"]) / 1_000_000, 6)


def call_agent(prompt: str, model: str) -> dict:
    """Return normalized agent I/O: {answer, trace, usage}.

    replay reads a cassette; record/live drive the real NEXUS AIService.
    """
    cp = cassette_path(model, prompt)
    if MODE == "replay":
        if not cp.exists():
            raise FileNotFoundError(
                f"No cassette for prompt (model={model}) at {cp}. "
                f"Record it first with MODE=record.")
        return json.loads(cp.read_text())

    # record / live — import lazily so replay/CI needs no backend deps.
    import asyncio
    import sys
    sys.path.insert(0, str(HERE.parent))  # backend/ on path
    from app.core.database import AsyncSessionLocal  # type: ignore
    from app.services.ai_service import _run_tool_use_loop  # type: ignore

    async def _drive() -> dict:
        async with AsyncSessionLocal() as db:
            return await _run_tool_use_loop(db, prompt, model=model)

    raw = asyncio.run(_drive())
    result = {
        "answer": raw["answer"],
        "trace": raw["tool_calls"],
        "usage": {
            "input_tokens": raw["usage"]["input_tokens"],
            "output_tokens": raw["usage"]["output_tokens"],
        },
        "status": raw.get("status", "ok"),
    }
    if MODE == "record":
        cp.parent.mkdir(parents=True, exist_ok=True)
        cp.write_text(json.dumps(result, indent=2, default=str))
    return result


def load_dataset(path: str) -> list[dict]:
    text = Path(path).read_text()
    if path.endswith(".jsonl"):
        return [json.loads(l) for l in text.splitlines() if l.strip()]
    return json.loads(text)


def run(dataset: str, model: str, out: str) -> None:
    cases = load_dataset(dataset)
    results = []
    for case in cases:
        t0 = time.perf_counter()
        r = call_agent(case["prompt"], model)
        latency_ms = round((time.perf_counter() - t0) * 1000, 1)

        checks = scorers.score_case(case, r)
        passed = scorers.all_passed(checks)
        results.append({
            "id": case["id"],
            "category": case.get("category", "happy_path"),
            "prompt": case["prompt"],
            "answer": r["answer"],
            "trace": r["trace"],
            "checks": checks,
            "failed": scorers.failed_checks(checks),
            "passed": passed,
            # In replay, latency of reading a file is meaningless — use the recorded value.
            "latency_ms": r.get("usage", {}).get("latency_ms", latency_ms),
            "usage": r.get("usage", {}),
            "cost_usd": estimate_cost(model, r.get("usage", {})),
        })

    n = len(results)
    n_pass = sum(x["passed"] for x in results)
    Path(out).parent.mkdir(parents=True, exist_ok=True)
    Path(out).write_text(json.dumps(
        {"model": model, "mode": MODE, "n": n, "n_pass": n_pass, "results": results},
        indent=2, default=str))
    print(f"{n_pass}/{n} passed · model={model} · mode={MODE} · wrote {out}")


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("--dataset", required=True)
    ap.add_argument("--model", required=True)
    ap.add_argument("--out", required=True)
    run(**vars(ap.parse_args()))
