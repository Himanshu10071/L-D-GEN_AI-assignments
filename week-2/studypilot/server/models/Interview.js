import mongoose from "mongoose";

const { Schema, model } = mongoose;
const timestamps = { timestamps: true };
const profileId = { type: Schema.Types.ObjectId, ref: "InterviewProfile", required: true, index: true };

export const InterviewProfile = model("InterviewProfile", new Schema({
  role: { type: String, required: true, maxlength: 120 },
  experienceLevel: { type: String, required: true, enum: ["Beginner", "Intermediate", "Advanced"] },
  topics: { type: [String], validate: (topics) => topics.length > 0 },
}, timestamps));

export const PracticeSet = model("PracticeSet", new Schema({
  profileId,
  questionsText: { type: String, required: true, maxlength: 50_000 },
}, timestamps));

export const AnswerReview = model("AnswerReview", new Schema({
  profileId,
  question: { type: String, required: true, maxlength: 2000 },
  answer: { type: String, required: true, maxlength: 10_000 },
  feedback: { type: String, required: true, maxlength: 50_000 },
}, timestamps));
