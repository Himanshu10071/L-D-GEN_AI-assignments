import { z } from "zod";

export const objectId = z.string().regex(/^[a-f\d]{24}$/i);
export const text = (max) => z.string().trim().min(1).max(max);
export const proficiency = z.enum(["Beginner", "Intermediate", "Advanced"]);

export class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

export function parse(schema, data) {
  const result = schema.safeParse(data);
  if (!result.success) {
    const fields = result.error.issues.map((issue) => issue.path.join(".") || "request");
    throw new HttpError(400, `Invalid ${[...new Set(fields)].join(", ")}.`);
  }
  return result.data;
}
