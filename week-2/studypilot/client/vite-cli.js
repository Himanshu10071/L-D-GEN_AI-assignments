import { fileURLToPath } from "node:url";
import { build, createServer } from "vite";

const root = fileURLToPath(new URL(".", import.meta.url));
const configFile = fileURLToPath(new URL("./vite.config.js", import.meta.url));
if (process.argv.includes("build")) {
  await build({ root, configFile });
} else {
  const server = await createServer({ root, configFile });
  await server.listen();
  server.printUrls();
}
