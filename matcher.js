// The matching logic. Pure functions: no page access and no network, so it can be tested in Node.

// --- What we can recognise -------------------------------------------------
// Terms in the same group are related: having one counts as partial evidence for another.
// Words written in lower case match any case. Words with a capital match exactly ("Excel", not "excel at").
const term = (name, group, words, type = "skill") => ({ name, group, words: words.split("|"), type });

export const TERMS = [
  term("Python", "code", "python"),
  term("Java", "code", "java"),
  term("JavaScript / TypeScript", "code", "javascript|typescript|node.js"),
  term("SQL", "sql", "sql"),
  term("PostgreSQL", "database", "postgresql|postgres"),
  term("MySQL", "database", "mysql"),
  term("BigQuery", "warehouse", "bigquery"),
  term("Snowflake", "warehouse", "snowflake"),
  term("Redshift", "warehouse", "redshift"),
  term("GCP", "cloud", "gcp|google cloud"),
  term("AWS", "cloud", "aws|amazon web services"),
  term("Azure", "cloud", "azure"),
  term("Docker", "containers", "docker"),
  term("Kubernetes", "containers", "kubernetes|k8s"),
  term("CI/CD", "", "ci/cd|continuous integration|continuous delivery"),
  term("Airflow", "pipelines", "airflow"),
  term("dbt", "pipelines", "dbt"),
  term("Data pipelines", "pipelines", "data pipeline|data pipelines|etl|elt"),
  term("Tableau", "dashboards", "tableau"),
  term("Power BI", "dashboards", "power bi"),
  term("Looker", "dashboards", "looker|looker studio"),
  term("Excel", "", "Excel|spreadsheets"),
  term("Statistics", "analysis", "statistics|statistical"),
  term("A/B testing", "analysis", "a/b test|a/b tests|a/b testing|experimentation"),
  term("Forecasting", "analysis", "forecasting|forecasts|demand forecast"),
  term("LLMs", "ai", "llm|llms|large language model|large language models|generative ai|genai"),
  term("Prompt engineering", "ai", "prompt engineering|prompt design|prompts"),
  term("LLM evaluation", "ai", "llm evaluation|llm evals|evals|model evaluation"),
  term("Machine learning", "ai", "machine learning|ML"),
  term("APIs", "", "api|apis|REST"),
  term("Program management", "management", "program management|programme management|program manager"),
  term("Project management", "management", "project management|project manager"),
  term("Product management", "management", "product management|product manager"),
  term("Roadmaps", "planning", "roadmap|roadmaps"),
  term("PRDs", "planning", "prd|prds|product requirements"),
  term("Agile / Scrum", "delivery", "agile|scrum|kanban"),
  term("Jira", "tracker", "jira"),
  term("Asana", "tracker", "asana"),
  term("Stakeholder management", "", "stakeholder|stakeholders"),
  term("Risk management", "", "risk management|risks|risk register|risk review|risk reviews"),
  term("Budgeting", "", "budget|budgets|budgeting"),
  term("Fintech", "", "fintech|payments|banking", "domain"),
  term("Healthcare", "", "healthcare|healthtech|hospital|hospitals", "domain"),
  term("E-commerce / retail", "", "e-commerce|ecommerce|retail", "domain"),
  term("Logistics", "", "logistics|supply chain|freight", "domain"),
  term("Education", "", "edtech|e-learning", "domain"),
  term("SaaS", "", "saas", "domain"),
];

// "no AWS experience", "not yet used AWS", "haven't used AWS", but not "not only AWS".
const NEGATED_BEFORE = /(\b(no|not(?! (only|just))|without|never|lacks?|lacking|yet to|unfamiliar with)\b|n['’]t\b)[^.;,]{0,30}$/i;
// "AWS: none", "AWS (no experience)", "AWS experience: none"
const NEGATED_AFTER = /^( experience| skills?)?\s*(:\s*(none|no)\b|[-–(]\s*(none|no experience|not yet)\b)/i;

function mentions(line, { words }) {
  return words.some((word) => {
    const flags = word === word.toLowerCase() ? "gi" : "g";
    const escaped = word.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const pattern = new RegExp(`(?<![A-Za-z0-9])${escaped}(?![A-Za-z0-9])`, flags);
    return [...line.matchAll(pattern)].some((m) =>
      !NEGATED_BEFORE.test(line.slice(0, m.index)) && !NEGATED_AFTER.test(line.slice(m.index + m[0].length)));
  });
}

const toLines = (text) => text.split(/\r?\n/).map((l) => l.replace(/^[\s•*\-–]+/, "").trim()).filter(Boolean);

// --- Step 1: read the JD ---------------------------------------------------
const NICE = /nice[- ]to[- ]have|good[- ]to[- ]have|preferred|bonus|\ba plus\b|ideally|desirable/i;
const MUST = /must[- ]have|\bmust\b|required|requirements|qualifications|what you need|what you.ll need|you have/i;
const DUTIES = /responsibilities|what you.ll do|what you will do|the role/i;
const SKIP = /^(about|benefits|perks|what we offer|why join)/i;

export function extractRequirements(jd) {
  const found = new Map();
  let section = "must"; // text with no headings is treated as requirements

  const add = (key, requirement) => {
    const known = found.get(key);
    if (!known) found.set(key, requirement);
    else if (requirement.must) known.must = true;
  };

  for (const line of toLines(jd)) {
    const isHeading = line.length < 60 && (line.endsWith(":") || (SKIP.test(line) && !/[.,]/.test(line)));
    if (isHeading) {
      section = SKIP.test(line) ? "skip" : NICE.test(line) ? "nice" : DUTIES.test(line) ? "nice" : "must";
      continue;
    }
    if (section === "skip") continue;
    const must = NICE.test(line) ? false : MUST.test(line) ? true : section === "must";

    const years = line.match(/(\d{1,2})\s*(?:\+|(?:-|–|to)\s*\d{1,2}\+?)?\s*(?:years|yrs)/i);
    if (years) {
      const need = Number(years[1]);
      const known = found.get("years");
      // ponytail: one total-experience check using the largest number asked for. Per-skill years need the LLM mode.
      if (!known || (must && !known.must) || (must === known.must && need > known.years)) {
        found.set("years", { type: "years", label: `${need}+ years of experience`, years: need, must });
      }
    }
    for (const t of TERMS) if (mentions(line, t)) add(t.name, { type: t.type, label: t.name, must });
  }
  return [...found.values()].sort((a, b) => b.must - a.must);
}

// --- Step 2: find evidence in the CV ---------------------------------------
const MONTHS = "jan feb mar apr may jun jul aug sep oct nov dec".split(" ");
const EDUCATION = /university|college|school|degree|bachelor|master|\bb\.?(a|e|sc|tech)\b|\bm\.?(a|sc|tech|ba)\b/i;

export function yearsOfExperience(cv, today = new Date()) {
  const point = "(?:([A-Za-z]{3})[a-z]*\\.?\\s+)?((?:19|20)\\d{2})";
  const range = new RegExp(`${point}\\s*(?:-|–|—|to)\\s*(?:${point}|(present|now|current))`, "i");
  const monthIndex = (year, name, fallback) => {
    const m = name ? MONTHS.indexOf(name.toLowerCase()) : -1;
    return Number(year) * 12 + (m === -1 ? fallback : m);
  };
  const jobs = [];
  for (const line of toLines(cv)) {
    const m = line.match(range);
    if (!m || EDUCATION.test(line)) continue;
    // With no month given, count from January to January, so "2018 - 2020" is two years.
    const start = monthIndex(m[2], m[1], 0);
    const end = m[5] ? today.getFullYear() * 12 + today.getMonth() : monthIndex(m[4], m[3], 0);
    if (end > start) jobs.push({ start, end, line });
  }
  // Merge overlapping jobs so that two jobs at once are not counted twice.
  let months = 0, reached = 0;
  for (const { start, end } of [...jobs].sort((a, b) => a.start - b.start)) {
    months += Math.max(0, end - Math.max(start, reached));
    reached = Math.max(reached, end);
  }
  if (jobs.length) return { years: months / 12, evidence: jobs.map((j) => j.line).join(" | ") };

  const stated = toLines(cv).map((line) => ({ line, m: line.match(/(\d{1,2})\+?\s*(?:years|yrs)/i) })).find((x) => x.m);
  return stated ? { years: Number(stated.m[1]), evidence: stated.line } : { years: 0, evidence: "" };
}

export function findEvidence(requirement, cv, today) {
  if (requirement.type === "years") {
    const { years, evidence } = yearsOfExperience(cv, today);
    const status = years >= requirement.years ? "matched" : years >= requirement.years / 2 ? "partial" : "missing";
    const reason = years ? `About ${years.toFixed(1)} years found` : "No dates or years found";
    return { ...requirement, status, evidence, reason };
  }
  const wanted = TERMS.find((t) => t.name === requirement.label);
  // Prefer a full sentence over a bare skills list: it is stronger evidence.
  const lines = toLines(cv).sort((a, b) => /^(key )?skills/i.test(a) - /^(key )?skills/i.test(b));
  const direct = lines.find((line) => mentions(line, wanted));
  if (direct) return { ...requirement, status: "matched", evidence: direct, reason: "Mentioned in the CV" };

  for (const other of TERMS) {
    if (!wanted.group || other === wanted || other.group !== wanted.group) continue;
    const line = lines.find((l) => mentions(l, other));
    if (line) return { ...requirement, status: "partial", evidence: line, reason: `Related: ${other.name}` };
  }
  return { ...requirement, status: "missing", evidence: "", reason: "Not found in the CV" };
}

// --- Step 3: score ---------------------------------------------------------
const POINTS = { matched: 1, partial: 0.5, missing: 0 };

export function score(results) {
  if (!results.length) return null;
  const weight = (r) => (r.must ? 2 : 1);
  const earned = results.reduce((sum, r) => sum + weight(r) * POINTS[r.status], 0);
  const possible = results.reduce((sum, r) => sum + weight(r), 0);
  return Math.round((earned / possible) * 100) / 10;
}

export const matchWithRules = (jd, cv, today) => extractRequirements(jd).map((r) => findEvidence(r, cv, today));

// --- Safety check for LLM answers ------------------------------------------
// The model must quote the CV. A quote that is not really there does not count.
export function verifyQuotes(results, cv) {
  const flat = (s) => s.replace(/\s+/g, " ").trim().toLowerCase();
  const haystack = flat(cv);
  return results.map((r) => {
    if (r.status === "missing") return { ...r, evidence: "" };
    const quote = flat(r.evidence);
    if (quote.length > 2 && haystack.includes(quote)) return r;
    return { ...r, status: "missing", evidence: "", reason: "The model's quote was not found in the CV, so it was not counted" };
  });
}
