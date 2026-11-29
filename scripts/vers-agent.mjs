// Create or update the Vers conversational agent on ElevenLabs from vers/agent.json + vers/prompt.md + vers/listes.json.
//   node scripts/vers-agent.mjs          -> dry run: print what would be sent
//   node scripts/vers-agent.mjs --go     -> create the agent (first time) or update it (agentId set)
// Key: C:\Users\chedo\.secrets\elevenlabs.key, or ELEVENLABS_API_KEY. Never printed.
import fs from "node:fs";
import path from "node:path";
import os from "node:os";

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname.replace(/^\/(\w:)/, "$1")), "..");
const cfgPath = path.join(root, "vers/agent.json");
const cfg = JSON.parse(fs.readFileSync(cfgPath, "utf8"));
const listes = JSON.parse(fs.readFileSync(path.join(root, "vers/listes.json"), "utf8"));
const prompt = fs.readFileSync(path.join(root, "vers/prompt.md"), "utf8").trimEnd() + "\n\n# Her Listes (reference)\n\n" +
  listes.map((l) => `## Liste ${l.n} : ${l.title}\nWords: ${l.words.join(", ")}` + (l.revisit ? `\nRevisit first (she wrote): ${Object.entries(l.revisit).map(([w, x]) => `${w} (she wrote « ${x} »)`).join(", ")}` : "") + `\nStory: ${l.story}`).join("\n\n") + "\n";

const body = {
  name: cfg.name,
  conversation_config: {
    agent: {
      first_message: cfg.firstMessage,
      language: cfg.language,
      prompt: { prompt, llm: cfg.llm, temperature: cfg.temperature },
      dynamic_variables: { dynamic_variable_placeholders: cfg.dynamicVariableDefaults },
    },
    tts: {
      voice_id: cfg.voice.id,
      model_id: cfg.voice.model,
      stability: cfg.voice.stability,
      similarity_boost: cfg.voice.similarityBoost,
      speed: cfg.voice.speed,
    },
    conversation: { max_duration_seconds: cfg.maxDurationSeconds },
    // Backchannels ("ouais", "euh") shouldn't cut Vers off mid-sentence (first family test, 2026-11-29).
    turn: { interruption_ignore_terms: cfg.ignoreWhileSpeaking, turn_timeout: cfg.silenceBeforeNudgeSeconds }, // she writes during the dictée
  },
  // A child's voice: don't keep recordings; keep text transcripts for a short review window only.
  platform_settings: {
    // Only these sites may start a chat (empty = anywhere, e.g. the ElevenLabs talk-to test page).
    ...(cfg.allowedHosts?.length ? { auth: { enable_auth: false, allowlist: cfg.allowedHosts.map((hostname) => ({ hostname })) } } : {}),
    call_limits: { agent_concurrency_limit: cfg.limits.concurrent, daily_limit: cfg.limits.perDay },
    privacy: { record_voice: cfg.privacy.recordVoice, delete_audio: cfg.privacy.deleteAudio, retention_days: cfg.privacy.retentionDays } },
};

if (!process.argv.includes("--go")) {
  console.log(JSON.stringify({ ...body, conversation_config: { ...body.conversation_config, agent: { ...body.conversation_config.agent, prompt: { ...body.conversation_config.agent.prompt, prompt: `(${prompt.length} chars from vers/prompt.md)` } } } }, null, 2));
  console.log(cfg.agentId ? `\nWould UPDATE agent ${cfg.agentId}` : "\nWould CREATE a new agent");
  process.exit(0);
}

let key = process.env.ELEVENLABS_API_KEY || "";
try { key = fs.readFileSync(path.join(os.homedir(), ".secrets/elevenlabs.key"), "utf8").split(/\r?\n/)[0].trim() || key; } catch {}
if (!key) { console.error("No ElevenLabs key found"); process.exit(1); }

const base = "https://api.elevenlabs.io/v1/convai";
const call = async (method, url, data) => {
  const r = await fetch(base + url, { method, headers: { "xi-api-key": key, "content-type": "application/json" }, body: data && JSON.stringify(data) });
  const out = await r.json().catch(() => ({}));
  if (!r.ok) { console.error(method, url, r.status, JSON.stringify(out, null, 2)); process.exit(1); }
  return out;
};

// Client tools (vers/tools/<name>.json): create the first time, update after; ids live in agent.json "tools".
cfg.tools = cfg.tools || {};
for (const f of fs.readdirSync(path.join(root, "vers/tools")).filter((f) => f.endsWith(".json"))) {
  const name = f.replace(/\.json$/, "");
  const tool_config = JSON.parse(fs.readFileSync(path.join(root, "vers/tools", f), "utf8"));
  if (cfg.tools[name]) await call("PATCH", `/tools/${cfg.tools[name]}`, { tool_config });
  else cfg.tools[name] = (await call("POST", "/tools", { tool_config })).id;
}
body.conversation_config.agent.prompt.tool_ids = Object.values(cfg.tools);
// Built-in tools: skip_turn lets Vers stay quiet while she writes the dictée; end_call lets it hang up after goodbye.
body.conversation_config.agent.prompt.built_in_tools = Object.fromEntries((cfg.builtInTools || []).map((t) => [t, { name: t, description: "", params: { system_tool_type: t } }]));

const api = base + "/agents";
const res = await fetch(cfg.agentId ? `${api}/${cfg.agentId}` : `${api}/create`, {
  method: cfg.agentId ? "PATCH" : "POST",
  headers: { "xi-api-key": key, "content-type": "application/json" },
  body: JSON.stringify(body),
});
const out = await res.json().catch(() => ({}));
if (!res.ok) { console.error(res.status, JSON.stringify(out, null, 2)); process.exit(1); }

const created = !cfg.agentId;
if (created) cfg.agentId = out.agent_id;
fs.writeFileSync(cfgPath, JSON.stringify(cfg, null, 2) + "\n");
console.log(`${created ? "Created" : "Updated"} agent ${cfg.agentId}`);
console.log(`Test it: https://elevenlabs.io/app/talk-to?agent_id=${cfg.agentId}`);
