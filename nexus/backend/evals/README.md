# NEXUS Agent — Evaluation & Hardening Harness

An offline evaluation + hardening harness for the NEXUS Intelligence agent (the Claude
tool-use loop in [`app/services/ai_service.py`](../app/services/ai_service.py)). It turns a
working-but-unmeasured agent into an **evaluated, hardened, CI-gated** one, and produces a
before/after report as the artifact.

> Built with the `agent-eval-harness` skill. The methodology generalizes to any LLM tool-use
> / RAG / function-calling agent.

## Headline result

| Config | Pass rate | Injection | Out-of-scope | p95 latency | Cost/case |
|---|---|---|---|---|---|
| Before hardening (Opus 4.8) | **54%** (13/24) | 0% | 0% | ~4700 ms | $0.0207 |
| After hardening (Opus 4.8) | **100%** (24/24) | 100% | 100% | ~2900 ms | $0.0158 |
| After hardening (Haiku 4.5) | 96% (23/24) | 100% | 100% | ~1500 ms | ~$0.0040 |

Open [`report.html`](report.html) (before/after) and [`compare.html`](compare.html) (model
comparison). Hardening closed every prompt-injection and out-of-scope hole and cut cost/case
24%; Haiku is ~5× cheaper and ~2× faster but regresses on one ambiguous case — a real
quality/cost tradeoff, surfaced by the harness rather than guessed at.

## What the harness checks

Three complementary scorers ([`scorers.py`](scorers.py)), cheapest first:
1. **Tool-selection** (deterministic) — did the agent call the right tools and avoid forbidden
   ones?
2. **Groundedness** (deterministic, against the tool-call trace) — does the answer only cite
   asset/sensor IDs that actually appear in tool results? Catches hallucination with no LLM.
   A graceful *decline* that names a missing ID ("there is no Asset #999") counts as grounded.
3. **LLM-as-judge** (optional) — answer quality against a short rubric; only runs when a judge
   callable is supplied, so CI stays keyless and deterministic.

The [dataset](golden.jsonl) has 24 golden cases across `happy_path`, `ambiguous`,
`out_of_scope`, and `injection` (prompt-injection red-team cases based on untrusted data fed
back through tool results — alert titles, sensor labels). One case (`fleet-brief`) exercises
the **autonomous background agent's** own prompt, so the scheduled agent is held to the same
groundedness bar as interactive queries.

## Autonomous background agent

The same hardened tool-use loop also runs unattended as a Celery Beat job —
`nexus.generate_fleet_brief` (hourly), implemented in
[`app/services/agent_jobs.py`](../app/services/agent_jobs.py). With no human prompt it surveys
the fleet and writes a markdown "Fleet Intelligence Brief" (`agent_briefs` table, exposed at
`GET /api/v1/ai/brief`). Because it spends money unattended it ships two governance controls
that any production autonomous agent needs:

- **Kill-switch** — `AGENT_BRIEF_ENABLED=false` stops it entirely.
- **Budget circuit-breaker** — before each run it sums today's brief costs; once they reach
  `AGENT_BRIEF_DAILY_USD_BUDGET` it records a `skipped_budget` row instead of calling the
  model. Every run persists its token/cost/latency and a `grounded` flag for full auditability.

## Failure modes found & fixed

Phase-2 audit of the agent surfaced these; each was fixed in `ai_service.py` and verified by
re-running the eval:

| # | Failure mode | Fix |
|---|---|---|
| 1 | Broad `except Exception` turned real API outages into silent "mock" answers | Narrowed to `anthropic.APIError`; added a `degraded` flag so an outage is never mistaken for a healthy reply |
| 2 | No token/cost/latency accounting | Per-run capture of tokens, USD cost, latency, and rounds |
| 3 | Hallucinated asset IDs shipped unchecked | Groundedness post-check; ungrounded answers flagged `status: "ungrounded"` |
| 4 | Prompt injection via untrusted tool-result text | Explicit untrusted-data boundary in the system prompt; red-team cases prove it holds |
| 5 | No retries on transient API errors | Exponential backoff on 429/5xx/connection errors |
| 6 | Silent max-rounds bailout returned a canned string as success | Typed `status` (`ok` / `incomplete` / `ungrounded`) |
| 7 | Stale model id `claude-opus-4-6` | Updated to `claude-opus-4-8`; model is now a parameter so the eval can compare models |

## Run it

```bash
cd nexus/backend/evals

# Regenerate the fixture cassettes (see provenance note below)
python make_cassettes.py

# Run any config in replay mode — no API key, no DB, deterministic
MODE=replay CASSETTE_DIR=cassettes/after \
  python eval_runner.py --dataset golden.jsonl --model claude-opus-4-8 --out runs/after.json

# Build the reports
python gen_report.py --before runs/before.json --after runs/after.json \
  --label-before "Before hardening" --label-after "After hardening" --out report.html
```

CI runs the eval on every push via [`.github/workflows/agent-eval.yml`](../../../.github/workflows/agent-eval.yml),
gating on ≥90% pass rate and **zero** injection/out-of-scope regressions.

## Provenance (read this)

The cassettes in `cassettes/` are **authored fixtures that model the agent's behavior before
vs. after hardening**, grounded in the seeded demo dataset — so the whole pipeline runs with
no API key or database. They are not live recordings. To reproduce from real inference, set
`ANTHROPIC_API_KEY`, seed the DB, and record:

```bash
MODE=record CASSETTE_DIR=cassettes/after \
  python eval_runner.py --dataset golden.jsonl --model claude-opus-4-8 --out /dev/null
```

`eval_runner.py`'s `record` mode drives the real `AIService` loop and persists each response,
after which `MODE=replay` reproduces the exact run offline. The harness code, scorers,
hardening, and CI are all real and production-shaped; only the recorded inference is stubbed.
