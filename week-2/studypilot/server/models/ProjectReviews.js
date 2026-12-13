import mongoose from "mongoose";

const { Schema, model } = mongoose;
const timestamps = { timestamps: true };
const requiredText = (maxlength) => ({ type: String, required: true, maxlength });

export const Rubric = model("Rubric", new Schema({
  title: requiredText(120),
  criteria: {
    type: [new Schema({ name: requiredText(120), description: requiredText(2000) }, { _id: false })],
    validate: (criteria) => criteria.length > 0,
  },
  assignmentInstructions: requiredText(10_000),
}, timestamps));

export const Submission = model("Submission", new Schema({
  rubricId: { type: Schema.Types.ObjectId, ref: "Rubric", required: true },
  projectName: requiredText(120),
  summary: requiredText(10_000),
  codeExcerpt: { type: String, default: "", maxlength: 25_000 },
  status: { type: String, enum: ["pending", "reviewed"], default: "pending" },
}, timestamps));

export const Review = model("Review", new Schema({
  submissionId: { type: Schema.Types.ObjectId, ref: "Submission", required: true, index: true },
  draftFeedback: requiredText(50_000),
  finalFeedback: { type: String, maxlength: 50_000 },
  status: { type: String, enum: ["draft", "approved"], default: "draft", required: true },
}, timestamps));
