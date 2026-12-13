import assert from "node:assert/strict";
import { once } from "node:events";
import { fileURLToPath } from "node:url";
import test from "node:test";
import mongoose from "mongoose";
import { MongoMemoryServer } from "mongodb-memory-server-core";
import { createTutorApp } from "../server/app.js";
import { queueConversations } from "../server/memory.js";
import { Conversation, Message } from "../server/models.js";

async function start(t, options) {
  const traces = [];
  const inputs = [];
  let fail = false;
  const server = createTutorApp({
    trace: (trace) => traces.push(trace),
    async generate(messages) {
      inputs.push(messages);
      return fail ? "" : "A synthetic explanation.";
    },
    ...options,
  }).listen(0, "127.0.0.1");
  t.after(() => { if (server.listening) return new Promise((resolve) => server.close(resolve)); });
  await once(server, "listening");
  const base = `http://127.0.0.1:${server.address().port}`;
  async function request(path, expected, method = "GET", body) {
    const response = await fetch(base + path, {
      method,
      ...(body && { headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }),
    });
    const data = response.status === 204 ? null : await response.json();
    assert.equal(response.status, expected, `${method} ${path}: ${JSON.stringify(data)}`);
    return data;
  }
  return {
    server,
    traces,
    inputs,
    request,
    fail: (enabled) => { fail = enabled; },
    chat: (conversationId, prompt, expected = 200) =>
      request("/api/tutor/chat", expected, "POST", { conversationId, prompt }),
    clear: (id) => request(`/api/tutor/conversations/${id}`, 204, "DELETE"),
  };
}

test("stateless, shared-array and keyed Map stages supply different model histories", async (t) => {
  for (const [mode, historyCounts] of [
    ["stateless", [0, 0, 0]], ["array", [0, 2, 4]], ["map", [0, 2, 0]],
  ]) {
    const api = await start(t, { mode });
    await api.chat("chat-A", "My preferred language is JavaScript.");
    await api.chat("chat-A", "Which language do I prefer?");
    await api.chat("chat-B", "Do you know my preferred language?");
    assert.deepEqual(api.traces.map((trace) => trace.historyCount), historyCounts);
    console.info(`[memory:${mode}] prior message counts ${historyCounts.join(" → ")}`);
  }
});

test("Map sessions isolate history, clear one chat, reject invalid requests, and restart empty", async (t) => {
  const api = await start(t, { mode: "map" });
  await api.chat("alpha", "My preferred language is JavaScript.");
  await api.chat("beta", "My preferred language is Python.");
  assert.equal((await api.chat("alpha", "Can you simplify that?")).conversationId, "alpha");
  assert.deepEqual(api.traces.at(-1).roles, ["system", "user", "assistant", "user"]);
  assert.match(api.inputs.at(-1)[1].content, /JavaScript/);
  assert.equal(api.inputs.at(-1).some(({ content }) => content.includes("Python")), false);

  api.fail(true);
  await api.chat("alpha", "This fails.", 502);
  api.fail(false);
  await api.chat("alpha", "This succeeds.");
  assert.equal(api.inputs.at(-1).some(({ content }) => content === "This fails."), false);
  await api.clear("alpha");
  await api.chat("alpha", "What was I doing?");
  assert.equal(api.traces.at(-1).historyCount, 0);
  await api.chat("beta", "Which language?");
  assert.match(api.inputs.at(-1)[1].content, /Python/);

  const calls = api.inputs.length;
  await api.chat("!invalid", "Some text", 400);
  await api.chat("alpha", "   ", 400);
  await api.request("/api/tutor/chat", 400, "POST", { prompt: "No ID" });
  assert.equal(api.inputs.length, calls);
  const restarted = await start(t, { mode: "map" });
  await restarted.chat("beta", "Which language?");
  assert.equal(restarted.traces.at(-1).historyCount, 0);
});

test("the request queue keeps each conversation ordered and recovers after failure", async () => {
  const run = queueConversations();
  let finish;
  const barrier = new Promise((resolve) => { finish = resolve; });
  const done = [];
  const blocking = run("alpha", async () => { await barrier; throw new Error("first turn failed"); });
  const waiting = run("alpha", () => done.push("alpha"));
  await run("beta", () => done.push("beta"));
  assert.deepEqual(done, ["beta"]);
  finish();
  await assert.rejects(blocking, /failed/);
  await waiting;
  assert.deepEqual(done, ["beta", "alpha"]);
});

test("MongoDB persists isolated pairs, orders history and reopens chats after restart", async (t) => {
  const mongo = await MongoMemoryServer.create({ binary: { downloadDir: fileURLToPath(new URL("../../.mongo-cache/", import.meta.url)) } });
  const connect = () => mongoose.connect(mongo.getUri(), { serverSelectionTimeoutMS: 3000 });
  t.after(async () => { await mongoose.disconnect(); await mongo.stop(); });
  await connect();
  await Promise.all([Conversation.init(), Message.init()]);
  const api = await start(t, { mode: "mongo" });
  await api.chat("coding", "My preferred language is JavaScript.");
  assert.equal(await Conversation.countDocuments(), 1);
  assert.equal(await Message.countDocuments(), 2);
  await api.chat("python", "My preferred language is Python.");
  await api.chat("coding", "How do I practise closures?");
  assert.deepEqual(api.traces.at(-1).roles, ["system", "user", "assistant", "user"]);
  assert.equal(api.inputs.at(-1).some(({ content }) => content.includes("Python")), false);
  assert.equal(await Message.countDocuments({ conversationId: "coding" }), 4);

  const expectedTitle = "My preferred language is JavaScript.";
  let listed = await api.request("/api/conversations", 200);
  assert.equal(listed[0].id, "coding");
  assert.equal(listed[0].title, expectedTitle);
  await api.request("/api/conversations/unknown/messages", 404);
  await api.request("/api/conversations/!/messages", 400);

  api.fail(true);
  await api.chat("coding", "This provider call fails.", 502);
  await api.chat("new-failed", "This should not create a conversation.", 502);
  assert.equal(await Conversation.countDocuments(), 2);
  assert.equal(await Message.countDocuments({ conversationId: "coding" }), 4);

  await new Promise((resolve) => api.server.close(resolve));
  await mongoose.disconnect();
  await connect();
  const restarted = await start(t, { mode: "mongo" });
  const { messages } = await restarted.request("/api/conversations/coding/messages", 200);
  assert.deepEqual(messages.map(({ role }) => role), ["user", "assistant", "user", "assistant"]);
  assert.deepEqual(messages[0], { role: "user", content: expectedTitle });
  assert.equal(restarted.inputs.length, 0);
  await restarted.chat("coding", "What did I ask about earlier?");
  assert.equal(restarted.traces.at(-1).historyCount, 4);
  assert.equal(await Message.countDocuments({ conversationId: "coding" }), 6);
  await restarted.clear("python");
  listed = await restarted.request("/api/conversations", 200);
  assert.equal(listed.length, 1);
  await mongoose.disconnect();
  await restarted.request("/api/conversations", 500);
});
