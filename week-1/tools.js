import { tool } from "langchain";

export function loggedTool(execute, definition) {
  return tool(async (input) => {
    console.info(`[tool] ${definition.name}`);
    return execute(input);
  }, definition);
}
