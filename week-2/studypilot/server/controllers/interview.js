import { z } from "zod";
import { AnswerReview, InterviewProfile, PracticeSet } from "../models/Interview.js";
import { interviewFeedback, interviewQuestions } from "../prompts/workspaces.js";
import { generateText } from "../services/llm.service.js";
import { HttpError, objectId, parse, proficiency, text } from "../validation.js";

const profileBody = z.object({ role: text(120), experienceLevel: proficiency, topics: z.array(text(120)).min(1).max(30) });
const practiceBody = z.object({ profileId: objectId, questionCount: z.number().int().min(1).max(10) });
const answerBody = z.object({ profileId: objectId, question: text(2000), answer: text(10_000) });

async function getProfile(id) {
  const profile = await InterviewProfile.findById(id).select("role experienceLevel topics").lean();
  if (!profile) throw new HttpError(404, "Interview profile not found.");
  return profile;
}

function ask(req, prompt, input) {
  return generateText(req.app.locals.generate, [
    { role: "system", content: prompt },
    { role: "user", content: JSON.stringify(input) },
  ]);
}

export async function createProfile(req, res) {
  res.status(201).json(await InterviewProfile.create(parse(profileBody, req.body)));
}

export async function listProfiles(_req, res) {
  res.json(await InterviewProfile.find().sort({ createdAt: -1 }).lean());
}

export async function generatePractice(req, res) {
  const { profileId, questionCount } = parse(practiceBody, req.body);
  const profile = await getProfile(profileId);
  const questionsText = await ask(req, interviewQuestions, { profile, questionCount });
  res.status(201).json(await PracticeSet.create({ profileId, questionsText }));
}

export async function reviewAnswer(req, res) {
  const { profileId, question, answer } = parse(answerBody, req.body);
  const profile = await getProfile(profileId);
  const feedback = await ask(req, interviewFeedback, { profile, question, answer });
  res.status(201).json(await AnswerReview.create({ profileId, question, answer, feedback }));
}

export async function listAnswerReviews(req, res) {
  const profileId = parse(objectId, req.params.id);
  await getProfile(profileId);
  res.json(await AnswerReview.find({ profileId }).sort({ createdAt: -1 }).lean());
}
