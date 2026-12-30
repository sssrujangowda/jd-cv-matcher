# jd-cv-matcher

Paste a job description and a CV, and see how well they match: each requirement, the CV line that proves it, a score out of 10 and the gaps.

**Live demo:** https://sssrujangowda.github.io/jd-cv-matcher/ (two samples load in one click)

![Fit score, gaps and evidence](docs/screenshot.png)

## The problem

A match score on its own is hard to trust. This demo shows its evidence: a requirement counts only if there is a line in the CV to point to.

## How it works

1. **Read the job description.** Headings and words such as "required" or "nice to have" decide whether each skill, domain or years requirement is a must-have.
2. **Look for evidence in the CV.**
   - Matched: the CV mentions it.
   - Partial: the CV shows something related (GCP when AWS was asked for), or at least half the years asked for.
   - Missing: nothing found, or the CV says it is lacking ("No AWS experience").
3. **Score.** Must-haves weigh 2 and nice-to-haves 1. Matched earns full weight, partial half, missing none. The total is scaled to 10.

## How accurate is it?

The keyword rules were run once on 12 made-up job and CV pairs (`data/labelled.json`). The pairs were chosen to include hard cases built to trip keyword rules, so these numbers are not typical accuracy.

| Measure | Result |
|---|---|
| Average score difference, all 12 pairs | 2.6 points out of 10 |
| Average score difference, the nine pairs left without the three largest misses | 1.1 points out of 10 |
| Provisional precision: matches the answer key agrees with | 67% (18 of 27) |
| Provisional recall: answer-key matches the rules found | 72% (18 of 25) |

- Three pairs cause about 70% of the score difference: skills described in other words, a bare keyword list, and a passing mention.
- On these pairs the scores are no closer than giving every CV a 6.5. Use the evidence table, not the score alone.
- **Precision and recall are provisional.** The requirement answer key is AI-drafted and has not been reviewed by me.
- The scores compared against are AI-drafted scores, reviewed and kept by me. I saw the drafts while reviewing and kept all 12. No recruiter was involved. AI also drafted the pairs.
- The rules were not changed after seeing the results. The "no experience" handling was added just before, and pair 4 tests it.
- In pair 1, the rules read "Program management" from the job title. The answer key does not list it, so it counts as wrong.
- LLM mode is not covered.

## Two ways to match

| | Keyword rules (default) | LLM (your own Anthropic API key; experimental, untested with a live key) |
|---|---|---|
| Understands | A fixed list of skills and domains | Any wording |
| Data leaves the page | No | The job description and CV go to Anthropic |
| Score | Calculated in code | Calculated by the same code |

In LLM mode the model must quote the CV. If a quote is not really there, the requirement is marked missing.

## API key safety

There is no server. The key is sent only to `api.anthropic.com`, is not saved anywhere, and is gone when the tab closes or reloads. A Content-Security-Policy makes the browser block this page's requests to any address except its own site and Anthropic.

## Limits

- The rules know only the terms in `matcher.js`. Requirements outside that list are not seen, so they do not lower the score.
- A mention counts as evidence. The rules cannot tell deep experience from a passing one.
- Years are total experience, not years per skill.
- In LLM mode the quote is checked, but whether it truly supports the requirement is the model's judgement.
- This is a guide for reading a job description, not a tool for hiring decisions.

## Run it

```bash
python -m http.server     # then open http://localhost:8000
node test.mjs             # tests; add -v to see both samples in full
node accuracy.mjs         # repeats the accuracy check
```

The sample job descriptions and CV are made up.
