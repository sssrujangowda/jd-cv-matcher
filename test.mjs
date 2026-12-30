// Run with: node test.mjs
import assert from "node:assert/strict";
import { extractRequirements, findEvidence, matchWithRules, score, verifyQuotes, yearsOfExperience } from "./matcher.js";
import { CV, JDS } from "./samples.js";
import { agreement } from "./accuracy.mjs";

const today = new Date(2026, 11, 1);
const get = (results, label) => results.find((r) => r.label === label);

// Priorities come from headings and from words in the line.
const reqs = extractRequirements("About us:\nWe love Java.\nRequirements:\n- SQL\n- Docker is a plus\nNice to have:\n- Python\n- SQL");
assert.equal(get(reqs, "SQL").must, true);
assert.equal(get(reqs, "Docker").must, false);
assert.equal(get(reqs, "Python").must, false);
assert.equal(get(reqs, "Java"), undefined, "company blurb is ignored");

// Words match whole words only.
assert.equal(extractRequirements("JavaScript").some((r) => r.label === "Java"), false);
assert.equal(extractRequirements("You excel at calm delivery").length, 0);

// Matched, partial and missing.
const status = (label, cv) => findEvidence({ type: "skill", label, must: true }, cv).status;
assert.equal(status("AWS", "Ran services on AWS"), "matched");
assert.equal(status("AWS", "Ran services on GCP"), "partial");
assert.equal(status("AWS", "Wrote poems"), "missing");
assert.equal(status("AWS", "I have not used AWS"), "missing");

// Negation: saying you lack something is not evidence of it.
for (const line of ["No AWS experience", "Have not yet used AWS", "I haven't used AWS", "AWS: none", "AWS (no experience)", "Never worked with AWS"])
  assert.equal(status("AWS", line), "missing", line);
for (const line of ["Not only AWS but also Azure", "No downtime in 2 years; ran everything on AWS", "AWS experience: 4 years"])
  assert.equal(status("AWS", line), "matched", line);
assert.equal(status("Kubernetes", "Not yet used Kubernetes, but run Docker daily"), "partial");
assert.equal(status("Risk management", "Ran weekly risk reviews"), "matched");

// Years: overlaps count once, study does not count, plain statements are a fallback.
assert.equal(yearsOfExperience("Job A, Jan 2020 - Jan 2023\nJob B, Jan 2022 - Jan 2024", today).years, 4);
assert.equal(yearsOfExperience("B.Sc., Some University, 2010 - 2014", today).years, 0);
assert.equal(yearsOfExperience("7 years in sales", today).years, 7);

// Score: a must-have weighs twice as much as a nice-to-have.
assert.equal(score([{ must: true, status: "matched" }, { must: false, status: "missing" }]), 6.7);
assert.equal(score([{ must: true, status: "partial" }]), 5);
assert.equal(score([]), null);

// An invented quote does not count.
const checked = verifyQuotes([
  { status: "matched", evidence: "Wrote  SQL for weekly" },
  { status: "matched", evidence: "Led a team of 500" },
  { status: "partial", evidence: "" },
], CV);
assert.deepEqual(checked.map((r) => r.status), ["matched", "missing", "missing"]);

// Accuracy numbers, on a toy pair: SQL right, Python wrongly matched, "German" never seen by the rules.
const toy = agreement([{ id: 1, name: "toy", jd: "Requirements:\n- SQL\n- Python\n- German", cv: "Skills: SQL, Python", reviewed_score: 6, matched: ["SQL", "German"], missing: ["Python"] }], today);
assert.deepEqual(toy.counts, { right: 1, wrong: 1, missed: 1 });
assert.deepEqual([toy.precision, toy.recall, toy.mean_score_difference], [0.5, 0.5, 4]);

// The samples show all three results and clearly different scores.
const program = matchWithRules(JDS.program, CV, today), analyst = matchWithRules(JDS.analyst, CV, today);
for (const [name, results] of Object.entries({ program, analyst })) {
  assert.deepEqual([...new Set(results.map((r) => r.status))].sort(), ["matched", "missing", "partial"], name);
  if (process.argv.includes("-v")) { console.log(name, score(results)); console.table(results, ["label", "must", "status", "reason", "evidence"]); }
}
assert.ok(score(program) > score(analyst) + 2);
console.log("All checks passed");
