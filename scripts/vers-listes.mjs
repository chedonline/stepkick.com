// Snapshot the dictée Listes (skills/dictee/examples/liste-*.json) into vers/listes.json for the Vers agent.
// Re-run whenever a new Liste is added, then: node scripts/vers-agent.mjs --go
//   node scripts/vers-listes.mjs [path/to/skills/dictee/examples]
// Default path: ../../skills/dictee/examples (the rig's Dropbox\claude layout), then ../skills/dictee/examples.
import fs from "node:fs";
import path from "node:path";

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname.replace(/^\/(\w:)/, "$1")), "..");
const candidates = [process.argv[2], "../../skills/dictee/examples", "../skills/dictee/examples"].filter(Boolean).map((p) => path.resolve(root, p));
const dir = candidates.find((p) => fs.existsSync(p));
if (!dir) { console.error("Couldn't find skills/dictee/examples. Pass its path."); process.exit(1); }

const words = (s) => [...s.matchAll(/\[([^\]]+)\]/g)].map((m) => m[1]);
const clean = (s) => s.replace(/\[([^\]]+)\]/g, "$1").replace(/\*/g, "").replace(/\s+\([^)]*\)/g, "");

const listes = fs.readdirSync(dir).filter((f) => /^liste-\d+.*\.json$/.test(f)).map((f) => {
  const d = JSON.parse(fs.readFileSync(path.join(dir, f), "utf8"));
  const all = [d.text, ...(d.phrases || [])].join(" ");
  const seen = new Set();
  const list = words(all).map((w) => w.replace(/\*/g, "")).filter((w) => !seen.has(w.toLowerCase()) && seen.add(w.toLowerCase()));
  return { n: parseInt(String(d.liste).match(/\d+/)[0], 10), title: d.title, words: list, story: clean(d.text) };
}).sort((a, b) => a.n - b.n);

// Misses from graded sheets (skills/dictee/results.json, the photo check) -> words to revisit first in the games.
try {
  const { results } = JSON.parse(fs.readFileSync(path.join(dir, "../results.json"), "utf8"));
  for (const r of results) {
    const l = listes.find((x) => x.n === r.liste);
    if (!l) continue;
    l.revisit = { ...(l.revisit || {}), ...r.missed };
  }
} catch { /* no results yet */ }

fs.writeFileSync(path.join(root, "vers/listes.json"), JSON.stringify(listes, null, 2) + "\n");
// The page (public/vers) only needs the words, to notice which ones she says out loud.
fs.mkdirSync(path.join(root, "public/vers"), { recursive: true });
fs.writeFileSync(path.join(root, "public/vers/words.json"), JSON.stringify(listes.map(({ n, title, words }) => ({ n, title, words }))) + "\n");
console.log(listes.map((l) => `Liste ${l.n} "${l.title}": ${l.words.length} words` + (l.revisit ? `, revisit: ${Object.entries(l.revisit).map(([w, x]) => `${w} (wrote ${x})`).join(", ")}` : "")).join("\n"));
