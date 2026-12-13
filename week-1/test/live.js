import "dotenv/config";
import { once } from "node:events";
import { mkdir, writeFile } from "node:fs/promises";
import { setTimeout as delay } from "node:timers/promises";
import { createAi } from "../ai.js";
import { createApp } from "../app.js";
import { scenarios } from "./cases.js";

const args = process.argv.slice(2);
const sample = args.includes("sample");
const selected = args.filter((argument) => argument !== "sample");
const assignments = scenarios.filter(([path]) => !selected.length || selected.includes(path));
if (!assignments.length) throw new Error("Supply one of the documented endpoint paths.");

const output = new URL("./reports/", import.meta.url);
await mkdir(output, { recursive: true });
const ai = createAi(process.env);
const server = createApp(ai).listen(0, "127.0.0.1");
await once(server, "listening");
const base = `http://127.0.0.1:${server.address().port}`;
const originalLog = console.info;
let trace = [];
let failures = 0;

function escapeHtml(value) {
  return String(value).replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
}

function json(value) {
  return escapeHtml(JSON.stringify(value, null, 2).replaceAll("\\n", "\n"));
}

console.info = (message, ...args) => {
  if (typeof message === "string" && message.startsWith("[tool] ")) trace.push(message);
  originalLog(message, ...args);
};

try {
  for (const [path, allCases] of assignments) {
    const cases = sample
      ? [...allCases.slice(0, 3), allCases[path === "/shopping/chat" ? 4 : 3], allCases.at(-1)]
      : allCases;
    const cards = [];
    for (const [name, body, expected] of cases) {
      trace = [];
      const response = await fetch(base + path, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(75_000),
      });
      const payload = await response.json();
      const passed = typeof expected === "number"
        ? response.status === expected
        : response.status === 200 && typeof payload.response === "string" && expected.test(payload.response);
      if (!passed) failures += 1;
      console.log(`${passed ? "PASS" : "CHECK"} ${response.status} ${path} ${name}`);
      cards.push(`<section><h2>${escapeHtml(name)}</h2>
<p><strong>HTTP ${response.status} · ${passed ? "Pass" : "Needs review"}</strong></p>
<h3>Request</h3><pre>${json(body)}</pre>
<h3>Response</h3><pre>${json(payload)}</pre>
${trace.length ? `<h3>Tool execution log</h3><pre>${escapeHtml(trace.join("\n"))}</pre>` : ""}</section>`);
      if (response.status !== 400) await delay(process.env.AI_PROVIDER === "openrouter" ? 3500 : 1500);
    }
    const [, assignment] = path.split("/");
    await writeFile(new URL(`${assignment}.html`, output), `<!doctype html>
<html lang="en"><meta charset="utf-8"><title>POST ${escapeHtml(path)}</title>
<style>
body { max-width: 980px; margin: 40px auto; padding: 0 24px; color: #192131; background: #f3f5f8; font: 17px system-ui; }
section { background: #fff; border: 1px solid #c9d0da; border-radius: 8px; padding: 20px; margin: 16px 0; }
h2 { margin-top: 0; } h3 { font-size: 1rem; }
pre { white-space: pre-wrap; overflow-wrap: anywhere; background: #f3f5f8; padding: 12px; font-size: 15px; }
</style>
<h1>POST ${escapeHtml(path)}</h1><p>Week 1 live requests · ${escapeHtml(process.env.AI_PROVIDER || "gemini")}</p>${cards.join("\n")}</html>`);
  }
} finally {
  console.info = originalLog;
  server.close();
}

if (failures) process.exitCode = 1;
