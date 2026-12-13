import { GoogleGenAI } from "@google/genai";
import { ChatGoogle } from "@langchain/google/node";
import { TavilySearch } from "@langchain/tavily";
import { createAgent } from "langchain";
import { z } from "zod";
import { finalText, nonblank, UpstreamError } from "./http.js";
import { loggedTool } from "./tools.js";

const searchName = "tavily_search";
const searchFailure = "Current external information could not be verified through Tavily.";

function retrievedSources(messages) {
  const urls = new Set();
  for (const message of messages) {
    if (message.type !== "tool" || message.name !== searchName) continue;
    const result = JSON.parse(message.text);
    for (const item of result.results ?? []) {
      if (typeof item.url === "string" && /^https?:\/\//i.test(item.url)) urls.add(item.url);
    }
  }
  return urls;
}

export function citeSearchResults(answer, urls) {
  let cited = false;
  const grounded = answer.replace(/https?:\/\/[^\s<>)\]]+/gi, (match) => {
    const url = match.replace(/[.,;!?]+$/, "");
    if (!urls.has(url)) return "[unverified link omitted]";
    cited = true;
    return match;
  });
  return cited || !urls.size
    ? grounded
    : `${grounded}\n\nRetrieved sources\n${[...urls].slice(0, 5).join("\n")}`;
}

export function createAi({ GEMINI_API_KEY: apiKey, GEMINI_MODEL: model, TAVILY_API_KEY: tavilyApiKey }) {
  const native = apiKey && model && new GoogleGenAI({ apiKey, httpOptions: { timeout: 30_000 } });
  const chat = apiKey && model && new ChatGoogle({
    apiKey,
    model,
    platformType: "gai",
    temperature: 0.2,
    maxRetries: 1,
  });
  const tavily = tavilyApiKey && new TavilySearch({ tavilyApiKey, maxResults: 5, searchDepth: "basic" });
  const search = loggedTool(async ({ query }) => {
    if (!tavily) return { error: searchFailure };
    try {
      const result = await tavily.invoke({ query }, { signal: AbortSignal.timeout(15_000) });
      if (Array.isArray(result.results) && result.results.length) return { results: result.results };
    } catch {
      return { error: searchFailure };
    }
    return { error: searchFailure };
  }, {
    name: searchName,
    description: "Search the public web for recent job requirements, external product prices or specifications. Returns links and excerpts.",
    schema: z.object({ query: nonblank }),
  });

  function requireGemini() {
    if (!chat) throw new UpstreamError("Gemini is unavailable. Configure GEMINI_API_KEY and GEMINI_MODEL.");
  }

  return {
    search,
    async generate(systemInstruction, payload) {
      requireGemini();
      const result = await native.models.generateContent({
        model,
        contents: JSON.stringify(payload),
        config: { systemInstruction, temperature: 0.2 },
      });
      return finalText(result.text);
    },
    async invoke(system, payload) {
      requireGemini();
      const result = await chat.invoke([
        { role: "system", content: system },
        { role: "user", content: JSON.stringify(payload) },
      ], { signal: AbortSignal.timeout(30_000) });
      return finalText(result.text);
    },
    buildAgent({ tools, systemPrompt, requireSearch = false, requireTool = false }) {
      const agent = chat ? createAgent({ model: chat, tools, systemPrompt }) : null;
      return async (payload) => {
        requireGemini();
        if (requireSearch && !tavily) throw new UpstreamError(searchFailure);
        const { messages } = await agent.invoke(
          { messages: [{ role: "user", content: payload.prompt ?? JSON.stringify(payload) }] },
          { recursionLimit: 20, signal: AbortSignal.timeout(60_000) },
        );
        const last = messages.at(-1);
        const toolMessages = messages.filter((message) => message.type === "tool" && message.status !== "error");
        if (requireTool && !toolMessages.length) {
          throw new UpstreamError("The AI service did not retrieve the requested information.");
        }
        const urls = retrievedSources(toolMessages);
        if (!urls.size && (requireSearch || toolMessages.some((message) => message.name === searchName))) {
          throw new UpstreamError(searchFailure);
        }
        const answer = finalText(last?.type === "ai" && !last.tool_calls?.length ? last.text : undefined);
        return tools.includes(search) ? citeSearchResults(answer, urls) : answer;
      };
    },
  };
}
