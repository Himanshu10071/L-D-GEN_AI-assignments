import "dotenv/config";
import { createApp } from "./app.js";
import { connectDB } from "./config/db.js";
import { makeGenerator } from "./services/llm.service.js";

try {
  await connectDB();
  const port = Number(process.env.PORT || 8001);
  createApp(makeGenerator(process.env)).listen(port, "127.0.0.1", () => {
    console.info(`StudyPilot API listening on http://127.0.0.1:${port}`);
  });
} catch (error) {
  console.error("Database startup failed:", error.name);
  process.exitCode = 1;
}
