import express from "express";
import cors from "cors";
import goals from "./routes/goals.js";
import plans from "./routes/plans.js";
import ai from "./routes/ai.js";
import interview from "./routes/interview.js";
import projectReviews from "./routes/project-reviews.js";
import { HttpError } from "./validation.js";

export function createApp(generate) {
  const app = express();
  app.locals.generate = generate;
  app.use(cors({ origin: process.env.CLIENT_ORIGIN || ["http://127.0.0.1:5173", "http://localhost:5173"] }));
  app.use(express.json({ limit: "250kb" }));
  app.use("/api/goals", goals);
  app.use("/api/plans", plans);
  app.use("/api/ai", ai);
  app.use("/api", interview, projectReviews);
  app.use((_req, res) => res.status(404).json({ error: "Route not found." }));
  app.use((error, _req, res, next) => {
    if (res.headersSent) return next(error);
    if (error instanceof HttpError) return res.status(error.status).json({ error: error.message });
    if (["ValidationError", "CastError"].includes(error.name) || error.status === 400) {
      return res.status(400).json({ error: "Invalid request." });
    }
    if (error.status === 413) return res.status(413).json({ error: "Request body is too large." });
    console.error("[week2]", error.name);
    return res.status(500).json({ error: "Database or server error." });
  });
  return app;
}
