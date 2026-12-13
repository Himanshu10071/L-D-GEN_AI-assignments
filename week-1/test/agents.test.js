import assert from "node:assert/strict";
import { once } from "node:events";
import test from "node:test";
import { createAi } from "../ai.js";
import { createApp } from "../app.js";

test("agents execute tool calls and return only the final message over HTTP", async (t) => {
  const source = "https://example.org/backend-job";
  const realFetch = globalThis.fetch;
  const calls = [];
  let searchResults = [{ url: source, title: "Backend job", content: "Requires Node.js." }];

  t.mock.method(globalThis, "fetch", async (input, options) => {
    const request = new Request(input, options);
    const url = new URL(request.url);
    if (url.hostname === "127.0.0.1") return realFetch(input, options);
    if (url.hostname === "api.tavily.com") {
      calls.push("tavily");
      return Response.json({ results: searchResults });
    }
    assert.equal(url.hostname, "generativelanguage.googleapis.com");
    const body = await request.json();
    const userPrompt = body.contents[0].parts[0].text;
    const toolOutput = body.contents.flatMap(({ parts }) => parts)
      .map((part) => part.functionResponse).filter(Boolean);
    if (!toolOutput.length) assert.equal(body.toolConfig.functionCallingConfig.mode, "ANY");

    let parts;
    if (toolOutput.length) {
      const output = JSON.stringify(toolOutput);
      if (userPrompt.includes("library")) {
        assert.match(output, /10 PM/);
        parts = [{ text: "The library closes at 10 PM." }];
      } else {
        if (searchResults.length) assert.match(output, /backend-job/);
        parts = [{ text: `Backend roadmap. See ${source} and https://example.org/invented.` }];
      }
    } else if (userPrompt.includes("library")) {
      parts = [{ functionCall: { name: "get_university_information", args: { topic: "library" } } }];
    } else {
      parts = [{ functionCall: { name: "tavily_search", args: { query: "backend role Node.js" } } }];
    }
    return Response.json({ candidates: [{ content: { role: "model", parts }, finishReason: "STOP" }] });
  });

  const server = createApp(createAi({
    GEMINI_API_KEY: "test-key",
    GEMINI_MODEL: "gemini-3.1-flash-lite",
    TAVILY_API_KEY: "test-key",
  })).listen(0, "127.0.0.1");
  t.after(() => server.close());
  await once(server, "listening");
  const base = `http://127.0.0.1:${server.address().port}`;
  const post = (path, body) => fetch(base + path, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });

  const helpdesk = await post("/helpdesk/chat", { prompt: "When does the library close?" });
  assert.equal(helpdesk.status, 200);
  assert.deepEqual(await helpdesk.json(), { response: "The library closes at 10 PM." });
  assert.deepEqual(calls, []);

  const profile = { targetRole: "Backend Developer", currentSkills: [], location: "India", experienceLevel: "Entry-level" };
  const career = await post("/career/analyze", profile);
  assert.equal(career.status, 200);
  const { response } = await career.json();
  assert.match(response, /backend-job/);
  assert.doesNotMatch(response, /invented/);
  assert.deepEqual(calls, ["tavily"]);

  searchResults = [];
  const unavailable = await post("/career/analyze", profile);
  assert.equal(unavailable.status, 502);
  assert.match((await unavailable.json()).error, /could not be verified/);
});
