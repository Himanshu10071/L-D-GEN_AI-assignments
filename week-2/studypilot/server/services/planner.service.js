import { STUDY_PLANNER_SYSTEM_PROMPT, buildStudyPlannerPrompt } from "../prompts/GoalPrompt.js";
import { generateText } from "./llm.service.js";
import { HttpError } from "../validation.js";

const dayLength = 86_400_000;

export function planWindow(goal, now = new Date()) {
  const utcDay = (date) => Math.floor(date.getTime() / dayLength);
  const days = utcDay(goal.deadline) - utcDay(now) + 1;
  if (days < 1) throw new HttpError(400, "The study goal deadline has passed.");
  if (days > 30) throw new HttpError(400, "A plan can cover at most 30 calendar days.");
  return { days, availableHours: days * goal.hoursPerDay };
}

export function generateStudyPlan(generate, goal, days) {
  return generateText(generate, [
    { role: "system", content: STUDY_PLANNER_SYSTEM_PROMPT },
    { role: "user", content: buildStudyPlannerPrompt(goal, days) },
  ]);
}
