#!/usr/bin/env node
/**
 * Draft Amharic UI translations with Gemini.
 *
 *   GEMINI_API_KEY=... node scripts/translate-locales.mjs [--lang am] [--all]
 *
 * Translates only strings that are new or whose English text changed since the last run
 * (tracked in scripts/translation-sources.json), so a human reviewer only needs to check
 * what the script lists. --all retranslates everything.
 */
import { readFileSync, writeFileSync, readdirSync, existsSync, mkdirSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const args = process.argv.slice(2);
const lang = args.includes("--lang") ? args[args.indexOf("--lang") + 1] : "am";
const all = args.includes("--all");
// --only learn,flashcards: translate just these namespaces
const only = args.includes("--only") ? args[args.indexOf("--only") + 1].split(",") : null;
const LANGUAGE_NAMES = { am: "Amharic (አማርኛ, Ge'ez script)" };
// Tried in order; falls back when a model is rate-limited or overloaded
const MODELS = (process.env.TRANSLATE_MODELS || "gemini-3.5-flash,gemini-3.5-flash-lite").split(",");
let modelIndex = 0;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
// Prefer a separate key (another Google Cloud project) so content work never uses the live app's quota
const apiKey = process.env.CONTENT_GEMINI_API_KEY || process.env.GEMINI_API_KEY;
if (!apiKey) {
  console.error("Set GEMINI_API_KEY");
  process.exit(1);
}

const enDir = path.join(root, "src/locales/en");
const outDir = path.join(root, `src/locales/${lang}`);
const sourcesFile = path.join(root, "scripts/translation-sources.json");
mkdirSync(outDir, { recursive: true });

const readJson = (file, fallback) => (existsSync(file) ? JSON.parse(readFileSync(file, "utf8")) : fallback);

const flatten = (obj, prefix = "", out = {}) => {
  for (const [key, value] of Object.entries(obj)) {
    const full = prefix ? `${prefix}.${key}` : key;
    if (value && typeof value === "object") flatten(value, full, out);
    else out[full] = value;
  }
  return out;
};

const unflatten = (flat) => {
  const out = {};
  for (const [full, value] of Object.entries(flat)) {
    const parts = full.split(".");
    let node = out;
    parts.slice(0, -1).forEach((p) => (node = node[p] ??= {}));
    node[parts.at(-1)] = value;
  }
  return out;
};

const placeholders = (s) => (String(s).match(/{{\s*[\w.]+\s*}}/g) || []).sort().join("|");

// Reviewed Amharic terminology (keep in sync with scripts/amharic-fixes.py)
const GLOSSARY = [
  [/ፍላሽካርድ/g, "ፍላሽ ካርድ"],
  [/ኪዊዝ \(quiz\)/g, "ፈተና"],
  [/ኪዊዞች/g, "ፈተናዎች"],
  [/ኪዊዝ/g, "ፈተና"],
  [/ላይብረሪ/g, "ቤተ መጻሕፍት"],
  [/ቤተ-መጽሐፍት|ቤተ መጽሐፍት|ቤተ-መጻሕፍት/g, "ቤተ መጻሕፍት"],
  [/\bflashcards\b/g, "ፍላሽ ካርዶች"],
];
const normalize = (s) => GLOSSARY.reduce((text, [pattern, replacement]) => text.replace(pattern, replacement), s.trim());

// Models occasionally emit letters from other scripts (e.g. Georgian, Hebrew) inside Amharic words
const FOREIGN_SCRIPT = /[\u0370-\u03FF\u0400-\u052F\u0590-\u05FF\u0600-\u06FF\u10A0-\u10FF\u1C90-\u1CBF]/;

async function translateBatch(namespace, entries) {
  const prompt = `You translate the user interface of "Gobez", a study app for university and high-school students, from English into ${LANGUAGE_NAMES[lang]}.

Rules:
- Natural, friendly, concise UI wording a student in Ethiopia would expect; not word-for-word.
- Keep every {{placeholder}} exactly as written (same name, same braces).
- Keep the brand name "Gobez" and the terms "PDF" and "AI" in Latin script.
- Keep keyboard keys, URLs, emoji and punctuation such as "…" as they are.
- Return a JSON object with exactly the same keys, each mapped to its translation.

Namespace: ${namespace}
Strings:
${JSON.stringify(Object.fromEntries(entries), null, 2)}`;

  let body;
  for (let attempt = 1; ; attempt++) {
    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${MODELS[modelIndex]}:generateContent`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-goog-api-key": apiKey },
        body: JSON.stringify({
          contents: [{ parts: [{ text: prompt }] }],
          generationConfig: { responseMimeType: "application/json", temperature: 0.2 },
        }),
      }
    );
    if (res.ok) {
      body = await res.json();
      break;
    }
    const retryable = res.status === 429 || res.status >= 500;
    if (!retryable || attempt >= 8) throw new Error(`Gemini ${res.status}: ${(await res.text()).slice(0, 300)}`);
    if (modelIndex < MODELS.length - 1) {
      modelIndex += 1;
      console.warn(`  ${MODELS[modelIndex - 1]} returned ${res.status}; switching to ${MODELS[modelIndex]}`);
    } else {
      const wait = Math.min(60000, 5000 * 2 ** (attempt - 1));
      console.warn(`  ${res.status}; retrying in ${wait / 1000}s`);
      await sleep(wait);
    }
  }
  const text = body.candidates?.[0]?.content?.parts?.map((p) => p.text).join("") || "{}";
  return JSON.parse(text);
}

const sources = readJson(sourcesFile, {});
const report = [];

for (const file of readdirSync(enDir).filter((f) => f.endsWith(".json") && (!only || only.includes(f.replace(/\.json$/, "")))).sort()) {
  const namespace = file.replace(/\.json$/, "");
  const en = flatten(readJson(path.join(enDir, file), {}));
  const existing = flatten(readJson(path.join(outDir, file), {}));
  const previous = sources[namespace] || {};

  const todo = Object.entries(en).filter(
    ([key, value]) => all || !(key in existing) || previous[key] !== value
  );

  const result = {};
  for (const key of Object.keys(en)) if (key in existing && !todo.some(([k]) => k === key)) result[key] = existing[key];

  for (let i = 0; i < todo.length; i += 60) {
    const batch = todo.slice(i, i + 60);
    const translated = await translateBatch(namespace, batch);
    for (const [key, english] of batch) {
      let value = translated[key];
      if (typeof value === "string") value = normalize(value);
      if (typeof value !== "string" || !value || placeholders(value) !== placeholders(english) || FOREIGN_SCRIPT.test(value)) {
        console.warn(`  ! ${namespace}:${key} — bad or missing translation, kept English`);
        value = english;
      }
      result[key] = value;
      report.push({ namespace, key, english, translation: value });
    }
  }

  // Keep the English key order
  const ordered = Object.fromEntries(Object.keys(en).map((k) => [k, result[k] ?? en[k]]));
  writeFileSync(path.join(outDir, file), JSON.stringify(unflatten(ordered), null, 2) + "\n");
  sources[namespace] = en;
  writeFileSync(sourcesFile, JSON.stringify(sources, null, 2) + "\n"); // save progress per namespace
  console.log(`${namespace}: ${todo.length} translated, ${Object.keys(en).length} total`);
}

writeFileSync(sourcesFile, JSON.stringify(sources, null, 2) + "\n");

if (report.length) {
  const lines = ["| Key | English | Amharic draft |", "|---|---|---|"];
  for (const r of report) lines.push(`| ${r.namespace}:${r.key} | ${r.english.replace(/\|/g, "\\|")} | ${r.translation.replace(/\|/g, "\\|")} |`);
  writeFileSync(path.join(root, `scripts/translation-review-${lang}.md`), `# ${lang} strings to review\n\n${lines.join("\n")}\n`);
  console.log(`\n${report.length} strings to review → scripts/translation-review-${lang}.md`);
}
