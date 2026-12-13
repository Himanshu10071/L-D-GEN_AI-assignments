import "dotenv/config";
import mongoose from "mongoose";
import { ChatGoogle } from "@langchain/google/node";
import { ChatOpenAI } from "@langchain/openai";
import { createTutorApp, memoryModes } from "./app.js";
import { Conversation, Message } from "./models.js";

const {
  GEMINI_API_KEY, GEMINI_MODEL, MONGO_URI, MEMORY_MODE = "map", PORT = 8002,
  AI_PROVIDER = "gemini", OPENROUTER_API_KEY, OPENROUTER_MODEL = "openrouter/free",
} = process.env;

try {
  if (!["gemini", "openrouter"].includes(AI_PROVIDER)) throw new Error("Invalid AI_PROVIDER.");
  if (!memoryModes.includes(MEMORY_MODE)) throw new Error("Invalid MEMORY_MODE.");
  const model = AI_PROVIDER === "openrouter"
    ? OPENROUTER_API_KEY && new ChatOpenAI({
      apiKey: OPENROUTER_API_KEY, model: OPENROUTER_MODEL, temperature: 0.2,
      configuration: { baseURL: "https://openrouter.ai/api/v1" },
      maxTokens: 4000, maxRetries: 1,
    })
    : GEMINI_API_KEY && GEMINI_MODEL && new ChatGoogle({
      apiKey: GEMINI_API_KEY, model: GEMINI_MODEL, platformType: "gai", temperature: 0.2, maxRetries: 1,
    });
  if (MEMORY_MODE === "mongo") {
    if (!MONGO_URI) throw new Error("Set MONGO_URI to run MongoDB mode.");
    await mongoose.connect(MONGO_URI, { serverSelectionTimeoutMS: 5000 });
    await Promise.all([Conversation.init(), Message.init()]);
  }
  createTutorApp({
    mode: MEMORY_MODE,
    async generate(messages) {
      if (!model) throw new Error("The AI provider is unavailable.");
      const result = await model.invoke(messages, { signal: AbortSignal.timeout(45_000) });
      return result.text;
    },
    trace({ mode, historyCount, roles }) {
      console.info(`[memory:${mode}] prior messages=${historyCount}; model roles=${roles.join(", ")}`);
    },
  }).listen(Number(PORT), "127.0.0.1", () => console.info(`Tutor listening on http://127.0.0.1:${PORT}`));
} catch (error) {
  await mongoose.disconnect();
  console.error("Tutor startup failed:", error.name);
  process.exitCode = 1;
}
