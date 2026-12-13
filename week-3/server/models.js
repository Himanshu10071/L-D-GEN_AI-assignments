import mongoose from "mongoose";

const { Schema, model } = mongoose;
const schemaOptions = { timestamps: true, bufferCommands: false };
const conversationSchema = new Schema({
  _id: { type: String, required: true },
  title: { type: String, required: true, maxlength: 100 },
}, schemaOptions);

const messageSchema = new Schema({
  conversationId: { type: String, ref: "Conversation", required: true },
  role: { type: String, enum: ["user", "assistant"], required: true },
  content: { type: String, required: true },
}, schemaOptions);
messageSchema.index({ conversationId: 1, createdAt: 1, _id: 1 });

export const Conversation = model("Conversation", conversationSchema);
export const Message = model("Message", messageSchema);
