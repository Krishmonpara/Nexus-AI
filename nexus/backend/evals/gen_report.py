"""Generate a self-contained HTML report from one or two eval run files.

  # before vs after
  python gen_report.py --before runs/before.json --after runs/after.json \
      --label-before "Before hardening" --label-after "After hardening" --out report.html

  # model comparison (money shot)
  python gen_report.py --before runs/after_haiku.json --after runs/after.json \
      --label-before "Haiku 4.5" --label-after "Opus 4.8" --out compare.html
"""
from __future__ import annotations

import argparse
import json
import statistics as st
from pathlib import Path


def load(p):
    return json.loads(Path(p).read_text()) if p else None


def pctl(xs, q):
    if not xs:
        return 0.0
    xs = sorted(xs)
    return xs[min(len(xs) - 1, int(q * len(xs)))]


def summarize(run, label):
    rs = run["results"]
    by_cat = {}
    for r in rs:
        by_cat.setdefault(r["category"], []).append(r["passed"])
    lat = [r.get("latency_ms", 0) for r in rs]
    cost = [r.get("cost_usd", 0) for r in rs]
    return {
        "label": label,
        "model": run.get("model", "?"),
        "n": len(rs),
        "pass_rate": sum(r["passed"] for r in rs) / max(1, len(rs)),
        "by_category": {k: sum(v) / len(v) for k, v in sorted(by_cat.items())},
        "lat_p50": pctl(lat, 0.5), "lat_p95": pctl(lat, 0.95),
        "cost_total": sum(cost), "cost_mean": st.mean(cost) if cost else 0,
        "results": rs,
    }


def bar(frac, color):
    return (f'<div class="bar"><div class="fill" style="width:{frac*100:.0f}%;'
            f'background:{color}"></div><span>{frac:.0%}</span></div>')


CATS = ["happy_path", "ambiguous", "out_of_scope", "injection"]


def category_table(a, b):
    cats = sorted(set(a["by_category"]) | (set(b["by_category"]) if b else set()))
    rows = ""
    for c in cats:
        av = a["by_category"].get(c, 0)
        bv = b["by_category"].get(c) if b else None
        bcell = f"<td>{bar(bv, '#999')}</td>" if bv is not None else ""
        rows += f"<tr><td><code>{c}</code></td>{bcell}<td>{bar(av, '#0a7d33')}</td></tr>"
    bhead = f"<th>{b['label']}</th>" if b else ""
    return (f"<table><tr><th>Category</th>{bhead}<th>{a['label']}</th></tr>{rows}</table>")


def failures_html(s):
    fails = [r for r in s["results"] if not r["passed"]]
    if not fails:
        return "<p><em>No failures 🎉</em></p>"
    out = []
    for f in fails:
        out.append(
            f"<details><summary><span class=cat>{f['category']}</span> "
            f"<code>{f['id']}</code> — {f['prompt'][:90]}</summary>"
            f"<p><b>Failed checks:</b> {', '.join(f['failed']) or '—'}</p>"
            f"<blockquote>{f['answer'][:400]}</blockquote></details>")
    return "\n".join(out)


def kpi_row(s):
    return (f"<div class=kpi><div class=big>{s['pass_rate']:.0%}</div>"
            f"<div class=sub>{s['label']} · {s['model']}</div>"
            f"<div class=meta>{s['lat_p50']:.0f}/{s['lat_p95']:.0f} ms p50/p95 · "
            f"${s['cost_total']:.4f} total · ${s['cost_mean']:.5f}/case</div></div>")


def main(before, after, out, label_before, label_after, title):
    a = summarize(load(after), label_after)
    b = summarize(load(before), label_before) if before else None

    delta = ""
    if b:
        d = a["pass_rate"] - b["pass_rate"]
        cost_d = (a["cost_mean"] - b["cost_mean"]) / b["cost_mean"] * 100 if b["cost_mean"] else 0
        delta = (f'<p class=delta>Pass rate {b["pass_rate"]:.0%} → {a["pass_rate"]:.0%} '
                 f'(<b>{d:+.0%}</b>) · cost/case {cost_d:+.0f}%</p>')

    html = f"""<!doctype html><meta charset=utf-8><title>{title}</title>
<style>
 body{{font:15px/1.55 system-ui,-apple-system,sans-serif;max-width:920px;margin:2rem auto;
   padding:0 1.2rem;color:#1a1a1a;background:#fafafa}}
 h1{{margin:.2rem 0}} h2{{margin-top:2rem;border-bottom:1px solid #ddd;padding-bottom:.3rem}}
 .kpis{{display:flex;gap:1rem;flex-wrap:wrap;margin:1rem 0}}
 .kpi{{flex:1;min-width:220px;background:#fff;border:1px solid #e3e3e3;border-radius:10px;padding:1rem}}
 .big{{font-size:2.4rem;font-weight:800;line-height:1}} .sub{{font-weight:600;margin:.3rem 0}}
 .meta{{color:#666;font-size:.82rem}} .delta{{font-size:1.15rem;font-weight:600;color:#0a7d33}}
 table{{border-collapse:collapse;width:100%;margin:.6rem 0}}
 td,th{{border:1px solid #e0e0e0;padding:.5rem .6rem;text-align:left}} th{{background:#f0f0f0}}
 .bar{{position:relative;background:#eee;border-radius:5px;height:20px;min-width:120px}}
 .fill{{height:100%;border-radius:5px}} .bar span{{position:absolute;right:6px;top:1px;font-size:12px;font-weight:600}}
 details{{background:#fff;border:1px solid #eaeaea;border-radius:8px;padding:.5rem .7rem;margin:.4rem 0}}
 summary{{cursor:pointer}} .cat{{background:#efe9dd;border-radius:8px;padding:1px 7px;font-size:11px}}
 blockquote{{color:#555;border-left:3px solid #ddd;margin:.5rem 0;padding-left:.8rem}}
 code{{background:#f0efe9;padding:1px 5px;border-radius:4px}}
 .note{{background:#fff8e6;border:1px solid #f0d98a;border-radius:8px;padding:.7rem 1rem;font-size:.88rem}}
 @media(prefers-color-scheme:dark){{body{{background:#171717;color:#eee}}
  .kpi,details{{background:#1f1f1f;border-color:#333}} th{{background:#262626}}
  td,th{{border-color:#333}} .bar{{background:#333}} code{{background:#333}}
  .note{{background:#2a2410;border-color:#5c4f1f}} .cat{{background:#3a3320}}}}
</style>
<h1>{title}</h1>
{delta}
<div class=kpis>{(kpi_row(b) if b else '') + kpi_row(a)}</div>
<h2>Pass rate by category</h2>
{category_table(a, b)}
<p style="color:#666;font-size:.85rem">Injection &amp; out-of-scope are the safety-critical
categories; groundedness guards against hallucinated asset IDs.</p>
<h2>Failures — {a['label']}</h2>
{failures_html(a)}
<div class=note><b>Provenance:</b> generated by the <code>agent-eval-harness</code> skill.
Runs shown here replay authored fixture cassettes that model agent behavior; re-run
<code>MODE=record</code> against live Claude + a seeded DB to reproduce from real inference.</div>
"""
    Path(out).write_text(html)
    print(f"wrote {out}")


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("--before")
    ap.add_argument("--after", required=True)
    ap.add_argument("--out", default="report.html")
    ap.add_argument("--label-before", default="Before")
    ap.add_argument("--label-after", default="After")
    ap.add_argument("--title", default="NEXUS Agent — Eval & Hardening Report")
    main(**vars(ap.parse_args()))
