import { z } from "zod";
import { Review, Rubric, Submission } from "../models/ProjectReviews.js";
import { projectFeedback } from "../prompts/workspaces.js";
import { generateText } from "../services/llm.service.js";
import { HttpError, objectId, parse, text } from "../validation.js";

const criterion = z.object({ name: text(120), description: text(2000) });
const rubricBody = z.object({ title: text(120), criteria: z.array(criterion).min(1).max(20), assignmentInstructions: text(10_000) });
const submissionBody = z.object({ rubricId: objectId, projectName: text(120), summary: text(10_000), codeExcerpt: z.string().max(25_000).default("") });

async function getSubmission(id) {
  const submission = await Submission.findById(id).lean();
  if (!submission) throw new HttpError(404, "Submission not found.");
  return submission;
}

export async function createRubric(req, res) {
  res.status(201).json(await Rubric.create(parse(rubricBody, req.body)));
}

export async function listRubrics(_req, res) {
  res.json(await Rubric.find().select("title").sort({ createdAt: -1 }).lean());
}

export async function createSubmission(req, res) {
  const submission = parse(submissionBody, req.body);
  if (!await Rubric.exists({ _id: submission.rubricId })) throw new HttpError(404, "Rubric not found.");
  res.status(201).json(await Submission.create(submission));
}

export async function listSubmissions(_req, res) {
  const [submissions, approved] = await Promise.all([
    Submission.find().sort({ createdAt: -1 }).lean(),
    Review.distinct("submissionId", { status: "approved" }),
  ]);
  const reviewed = new Set(approved.map(String));
  res.json(submissions.map((submission) => ({
    ...submission,
    status: reviewed.has(String(submission._id)) ? "reviewed" : submission.status,
  })));
}

export async function createDraft(req, res) {
  const submissionId = parse(objectId, req.params.id);
  const { rubricId, projectName, summary, codeExcerpt } = await getSubmission(submissionId);
  const rubric = await Rubric.findById(rubricId).select("title criteria assignmentInstructions").lean();
  if (!rubric) throw new HttpError(404, "Rubric not found.");
  const draftFeedback = await generateText(req.app.locals.generate, [
    { role: "system", content: projectFeedback },
    { role: "user", content: JSON.stringify({ rubric, untrustedSubmission: { projectName, summary, codeExcerpt } }) },
  ]);
  res.status(201).json(await Review.create({ submissionId, draftFeedback }));
}

export async function approveReview(req, res) {
  const id = parse(objectId, req.params.id);
  const { finalFeedback } = parse(z.object({ finalFeedback: text(50_000) }), req.body);
  const prior = await Review.findById(id).lean();
  if (!prior) throw new HttpError(404, "Review not found.");
  if (prior.status !== "draft") throw new HttpError(409, "This review was already approved.");
  await getSubmission(prior.submissionId);

  const review = await Review.findOneAndUpdate(
    { _id: id, status: "draft" },
    { $set: { finalFeedback, status: "approved" } },
    { new: true, runValidators: true },
  );
  if (!review) throw new HttpError(409, "This review was already approved.");
  await Submission.updateOne({ _id: review.submissionId }, { $set: { status: "reviewed" } });
  res.json(review);
}

export async function listReviews(req, res) {
  const submissionId = parse(objectId, req.params.id);
  await getSubmission(submissionId);
  res.json(await Review.find({ submissionId }).sort({ createdAt: -1 }).lean());
}
