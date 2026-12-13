import { z } from "zod";

export const nonblank = z.string().trim().min(1);
export const promptBody = z.object({ prompt: nonblank });

export class UpstreamError extends Error {
  name = "UpstreamError";
}

export function finalText(value) {
  const text = typeof value === "string" ? value.trim() : "";
  if (!text) throw new UpstreamError("The AI service returned an empty answer.");
  return text;
}
