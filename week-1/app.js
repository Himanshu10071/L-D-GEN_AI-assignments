import express from "express";
import { customerSupport } from "./01-customer-support.js";
import { interviewEvaluator } from "./02-interview-evaluator.js";
import { careerResearch } from "./03-career-research.js";
import { universityHelpdesk } from "./04-university-helpdesk.js";
import { expenseAssistant } from "./05-expense-assistant.js";
import { shoppingAdvisor } from "./06-shopping-advisor.js";
import { finalText, UpstreamError } from "./http.js";

export function createApp({ generate, invoke, buildAgent, search }) {
  const app = express();
  app.use(express.json());
  const assignments = [
    customerSupport(generate),
    interviewEvaluator(invoke),
    careerResearch(buildAgent, search),
    universityHelpdesk(buildAgent),
    expenseAssistant(buildAgent),
    shoppingAdvisor(buildAgent, search),
  ];

  for (const { path, schema, answer } of assignments) {
    app.post(path, async (req, res) => {
      const request = schema.safeParse(req.body);
      if (!request.success) {
        const fields = request.error.issues.map((issue) => issue.path.join(".") || "body");
        return res.status(400).json({ error: "Invalid request.", fields: [...new Set(fields)] });
      }
      try {
        return res.json({ response: finalText(await answer(request.data)) });
      } catch (error) {
        console.error(`[upstream] ${path}: ${error.name}`);
        return res.status(502).json({
          error: error instanceof UpstreamError ? error.message : "The AI service could not complete the request.",
        });
      }
    });
  }

  app.use((error, _req, res, next) => {
    if (res.headersSent) return next(error);
    if (error.status === 400) return res.status(400).json({ error: "Malformed JSON request." });
    if (error.status === 413) return res.status(413).json({ error: "Request body is too large." });
    return res.status(500).json({ error: "Unexpected server error." });
  });
  return app;
}
