import { ChatGoogle } from "@langchain/google/node";
import { ChatOpenAI } from "@langchain/openai";
import { HttpError } from "../validation.js";

export function makeGenerator({
  GEMINI_API_KEY, GEMINI_MODEL, AI_PROVIDER = "gemini",
  OPENROUTER_API_KEY, OPENROUTER_MODEL = "openrouter/free",
}) {
  if (!["gemini", "openrouter"].includes(AI_PROVIDER)) throw new Error("Unknown AI_PROVIDER.");
  const llm = AI_PROVIDER === "openrouter"
    ? OPENROUTER_API_KEY && new ChatOpenAI({
      apiKey: OPENROUTER_API_KEY, model: OPENROUTER_MODEL, temperature: 0.2,
      configuration: { baseURL: "https://openrouter.ai/api/v1" },
      maxTokens: 5000, maxRetries: 1,
    })
    : GEMINI_API_KEY && GEMINI_MODEL && new ChatGoogle({
    apiKey: GEMINI_API_KEY,
    model: GEMINI_MODEL,
    platformType: "gai",
    temperature: 0.2,
    maxOutputTokens: 5000,
    maxRetries: 1,
  });
  return async (messages) => {
    if (!llm) throw new Error("AI provider configuration is missing.");
    const result = await llm.invoke(messages, { signal: AbortSignal.timeout(45_000) });
    return result.text;
  };
}

export async function generateText(generate, messages, maximum = 50_000) {
  try {
    const reply = await generate(messages);
    const content = typeof reply === "string" ? reply.trim() : "";
    if (!content || content.length > maximum) throw new Error("Invalid model text.");
    return content;
  } catch {
    throw new HttpError(502, "The AI provider could not generate a usable response.");
  }
}
