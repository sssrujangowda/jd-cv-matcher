// Compare the rules with the AI-drafted scores (reviewed by the author) and answer key (not reviewed). Run with: node accuracy.mjs
import { readFileSync, writeFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { matchWithRules, score } from "./matcher.js";

const TODAY = new Date(2026, 11, 30); // fixed, so "Present" gives the same result every time

export function agreement(pairs, today = TODAY) {
  let right = 0, wrong = 0, missed = 0;
  const details = pairs.map((pair) => {
    const results = matchWithRules(pair.jd, pair.cv, today);
    // Only "matched" counts as found. A partial match is still a gap.
    const found = results.filter((r) => r.status === "matched").map((r) => r.label);
    const falseMatches = found.filter((label) => !pair.matched.includes(label));
    const missedMatches = pair.matched.filter((label) => !found.includes(label));
    right += found.length - falseMatches.length;
    wrong += falseMatches.length;
    missed += missedMatches.length;
    const rulesScore = score(results) ?? 0;
    return { id: pair.id, name: pair.name, reviewed_score: pair.reviewed_score, rules_score: rulesScore,
      difference: Math.round((rulesScore - pair.reviewed_score) * 10) / 10, false_matches: falseMatches, missed_matches: missedMatches };
  });
  return {
    pairs: pairs.length,
    mean_score_difference: details.reduce((sum, d) => sum + Math.abs(d.difference), 0) / pairs.length,
    precision: right / (right + wrong), // of the requirements the rules marked matched, how many the answer key agrees with
    recall: right / (right + missed), // of the requirements the answer key marks matched, how many the rules found
    counts: { right, wrong, missed },
    details,
  };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const report = agreement(JSON.parse(readFileSync(new URL("data/labelled.json", import.meta.url))));
  writeFileSync(new URL("results/accuracy.json", import.meta.url), JSON.stringify(report, null, 2) + "\n");
  console.table(report.details, ["name", "reviewed_score", "rules_score", "difference"]);
  console.log({ ...report, details: undefined });
}
