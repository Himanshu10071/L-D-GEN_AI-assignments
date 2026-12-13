import "dotenv/config";
import { createAi } from "./ai.js";
import { createApp } from "./app.js";

const port = Number(process.env.PORT || 3000);
createApp(createAi(process.env)).listen(port, "127.0.0.1", () => {
  console.info(`Week 1 API listening on http://127.0.0.1:${port}`);
});
