import { GoogleGenAI } from "@google/genai";
import { ChatGoogle } from "@langchain/google/node";
import { ChatOpenAI } from "@langchain/openai";
import { TavilySearch } from "@langchain/tavily";
import { createAgent, createMiddleware } from "langchain";
import { z } from "zod";
import { finalText, nonblank, UpstreamError } from "./http.js";
import { loggedTool } from "./tools.js";

const searchName = "tavily_search";
const searchFailure = "Current external information could not be verified through Tavily.";

function retrievedSources(messages) {
  const urls = new Set();
  for (const message of messages) {
    if (message.type !== "tool" || message.name !== searchName || message.status === "error") continue;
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

export function createAi({
  GEMINI_API_KEY: apiKey, GEMINI_MODEL: model, TAVILY_API_KEY: tavilyApiKey,
  AI_PROVIDER = "gemini", OPENROUTER_API_KEY, OPENROUTER_MODEL = "openrouter/free",
}) {
  if (!["gemini", "openrouter"].includes(AI_PROVIDER)) throw new Error("Unknown AI_PROVIDER.");
  const useOpenRouter = AI_PROVIDER === "openrouter";
  const native = !useOpenRouter && apiKey && model && new GoogleGenAI({ apiKey, httpOptions: { timeout: 30_000 } });
  const gemini = !useOpenRouter && apiKey && model && new ChatGoogle({
    apiKey,
    model,
    platformType: "gai",
    temperature: 0.2,
    maxRetries: 1,
  });
  const chat = useOpenRouter
    ? OPENROUTER_API_KEY && new ChatOpenAI({
      apiKey: OPENROUTER_API_KEY, model: OPENROUTER_MODEL, temperature: 0.2,
      configuration: { baseURL: "https://openrouter.ai/api/v1" },
      maxTokens: 4000, maxRetries: 1,
    })
    : gemini;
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

  function requireModel() {
    if (!chat) throw new UpstreamError("The configured AI provider is unavailable. Check its API key and model.");
  }

  async function invoke(system, payload) {
    requireModel();
    const result = await chat.invoke([
      { role: "system", content: system },
      { role: "user", content: JSON.stringify(payload) },
    ], { signal: AbortSignal.timeout(45_000) });
    return finalText(result.text);
  }

  return {
    search,
    async generate(systemInstruction, payload) {
      requireModel();
      if (useOpenRouter) return invoke(systemInstruction, payload);
      const result = await native.models.generateContent({
        model,
        contents: JSON.stringify(payload),
        config: { systemInstruction, temperature: 0.2 },
      });
      return finalText(result.text);
    },
    invoke,
    buildAgent({ tools, systemPrompt, requireSearch = false, requireTool = false }) {
      const middleware = requireSearch || requireTool ? [createMiddleware({
        name: "requireEvidence",
        wrapModelCall(request, next) {
          const priorTools = request.messages.filter((message) => message.type === "tool");
          if (!priorTools.length) return next({ ...request, toolChoice: "required" });
          if (requireSearch && (retrievedSources(priorTools).size || priorTools.length >= 2)) {
            return next({ ...request, toolChoice: "none" });
          }
          return next(request);
        },
      })] : [];
      const agent = chat ? createAgent({ model: chat, tools, systemPrompt, middleware }) : null;
      return async (payload) => {
        requireModel();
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
