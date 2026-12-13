import express from "express";
import { z } from "zod";
import { createMemory, queueConversations } from "./memory.js";
import { createMongoMemory } from "./mongo-memory.js";
import { tutorMessages } from "./messages.js";

const idSchema = z.string().regex(/^[a-zA-Z0-9_-]{1,100}$/);
const chatSchema = z.object({ conversationId: idSchema, prompt: z.string().trim().min(1).max(12_000) });
export const memoryModes = ["stateless", "array", "map", "mongo"];

export function createTutorApp({ mode = "map", generate, trace = () => {} }) {
  if (!memoryModes.includes(mode)) throw new Error("Unknown memory mode.");
  const app = express();
  const memory = mode === "mongo" ? createMongoMemory() : createMemory(mode);
  const inOrder = queueConversations();
  const lockId = (id) => mode === "array" ? "shared-array" : id;
  app.use(express.json({ limit: "64kb" }));
  app.get("/api/tutor/config", (_req, res) => res.json({ mode }));

  app.post("/api/tutor/chat", async (req, res) => {
    const input = chatSchema.safeParse(req.body);
    if (!input.success) return res.status(400).json({ error: "Supply a valid conversation ID and a non-empty prompt." });
    const { conversationId, prompt } = input.data;
    return inOrder(lockId(conversationId), async () => {
      const history = await memory.read(conversationId);
      const messages = tutorMessages(history, prompt);
      trace({ mode, historyCount: history.length, roles: messages.map((message) => message.role) });
      let response;
      try {
        const generated = await generate(messages);
        response = typeof generated === "string" ? generated.trim() : "";
        if (!response) throw new Error("Empty model response.");
      } catch {
        return res.status(502).json({ error: "The AI provider could not generate a usable response." });
      }
      await memory.save(conversationId, [
        { role: "user", content: prompt },
        { role: "assistant", content: response },
      ]);
      return res.json({ conversationId, response });
    });
  });

  app.delete("/api/tutor/conversations/:id", async (req, res) => {
    const id = idSchema.safeParse(req.params.id);
    if (!id.success) return res.status(400).json({ error: "Invalid conversation ID." });
    await inOrder(lockId(id.data), () => memory.clear(id.data));
    return res.status(204).end();
  });

  if (mode === "mongo") {
    app.get("/api/conversations", async (_req, res) => res.json(await memory.list()));
    app.get("/api/conversations/:id/messages", async (req, res) => {
      const id = idSchema.safeParse(req.params.id);
      if (!id.success) return res.status(400).json({ error: "Invalid conversation ID." });
      const messages = await inOrder(id.data, () => memory.reopen(id.data));
      if (!messages) return res.status(404).json({ error: "Conversation not found." });
      return res.json({ conversationId: id.data, messages });
    });
  }

  app.use((_req, res) => res.status(404).json({ error: "Route not found." }));
  app.use((error, _req, res, next) => {
    if (res.headersSent) return next(error);
    if (error.status === 400) return res.status(400).json({ error: "Malformed JSON request." });
    if (error.status === 413) return res.status(413).json({ error: "Request body is too large." });
    console.error("[week3]", error.name);
    return res.status(500).json({ error: "Database or server error." });
  });
  return app;
}
