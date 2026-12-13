import { z } from "zod";
import { STUDY_ASSISTANT_SYSTEM_PROMPT } from "../prompts/ChatSystemPrompt.js";
import { generateText } from "../services/llm.service.js";
import { parse, text } from "../validation.js";

export async function chat(req, res) {
  const { prompt } = parse(z.object({ prompt: text(10_000) }), req.body);
  res.json({ response: await generateText(req.app.locals.generate, [
    { role: "system", content: STUDY_ASSISTANT_SYSTEM_PROMPT },
    { role: "user", content: prompt },
  ]) });
}
