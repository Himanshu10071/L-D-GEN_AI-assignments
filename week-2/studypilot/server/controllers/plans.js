import StudyPlan from "../models/StudyPlan.js";
import StudyGoal from "../models/StudyGoal.js";
import { z } from "zod";
import { generateStudyPlan, planWindow } from "../services/planner.service.js";
import { HttpError, objectId, parse, text } from "../validation.js";

const previewBody = z.object({ goalId: objectId });
const confirmBody = previewBody.extend({
  goalVersion: z.iso.datetime(),
  generatedPlan: text(50_000),
});

async function findGoal(goalId) {
  const goal = await StudyGoal.findById(goalId).lean();
  if (!goal) throw new HttpError(404, "Study goal not found.");
  return goal;
}
export async function listPlans(req, res) {
  res.json(await StudyPlan.find().populate("goalId", "subject").sort({ createdAt: -1 }));
}
export async function getPlan(req, res) {
  const plan = await StudyPlan.findById(req.params.id).populate("goalId", "subject");
  if (!plan) return res.status(404).json({ error: "Plan not found" });
  res.json(plan);
}
export async function createPlan(req, res) {
  const { goalId, title, generatedPlan, tasks = [] } = req.body;
  if (!await StudyGoal.exists({ _id: goalId })) return res.status(404).json({ error: "Goal not found" });
  res.status(201).json(await StudyPlan.create({ goalId, title, generatedPlan, tasks, source: "manual" }));
}

export async function previewPlan(req, res) {
  const { goalId } = parse(previewBody, req.body);
  const goal = await findGoal(goalId);
  const { days, availableHours } = planWindow(goal);
  const generatedPlan = await generateStudyPlan(req.app.locals.generate, goal, days);
  res.json({ goalId: String(goal._id), days, availableHours, goalVersion: goal.updatedAt.toISOString(), generatedPlan });
}

export async function confirmPlan(req, res) {
  const { goalId, goalVersion, generatedPlan } = parse(confirmBody, req.body);
  const goal = await findGoal(goalId);
  if (goal.updatedAt.toISOString() !== goalVersion) {
    throw new HttpError(409, "This goal changed since the preview. Generate a fresh preview.");
  }
  planWindow(goal);
  const saved = await StudyPlan.create({
    goalId, generatedPlan, title: `AI Study Plan: ${goal.subject}`.slice(0, 120), source: "ai", tasks: [],
  });
  res.status(201).json(saved);
}



export async function updatePlan(req, res) {
  const { title, generatedPlan, tasks } = req.body;
  const updates = Object.fromEntries(Object.entries({ title, generatedPlan, tasks }).filter(([, v]) => v !== undefined));
  const plan = await StudyPlan.findByIdAndUpdate(req.params.id, updates, { new: true, runValidators: true });
  if (!plan) return res.status(404).json({ error: "Plan not found" });
  res.json(plan);
}
export async function deletePlan(req, res) {
  if (!await StudyPlan.findByIdAndDelete(req.params.id)) return res.status(404).json({ error: "Plan not found" });
  res.status(204).end();
}
