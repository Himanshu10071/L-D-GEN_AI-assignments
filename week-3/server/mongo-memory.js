import mongoose from "mongoose";
import { Conversation, Message } from "./models.js";

async function read(id) {
  return Message.find({ conversationId: id }).sort({ createdAt: 1, _id: 1 })
    .select("role content -_id").lean();
}

export function createMongoMemory() {
  return {
    read,
    async save(id, pair) {
      const messages = pair.map((message) => ({
        _id: new mongoose.Types.ObjectId(),
        conversationId: id,
        ...message,
      }));
      try {
        await Message.insertMany(messages);
        await Conversation.updateOne(
          { _id: id },
          { $setOnInsert: { title: pair[0].content.slice(0, 100) } },
          { upsert: true, runValidators: true },
        );
      } catch (error) {
        try {
          await Message.deleteMany({ _id: { $in: messages.map(({ _id }) => _id) } });
        } catch {
          console.error("[mongo] Could not roll back an incomplete turn.");
        }
        throw error;
      }
    },
    async clear(id) {
      await Message.deleteMany({ conversationId: id });
      await Conversation.deleteOne({ _id: id });
    },
    async list() {
      const records = await Conversation.find().sort({ updatedAt: -1, _id: 1 }).lean();
      return records.map(({ _id, title, updatedAt }) => ({ id: _id, title, updatedAt }));
    },
    async reopen(id) {
      return await Conversation.exists({ _id: id }) ? read(id) : null;
    },
  };
}
