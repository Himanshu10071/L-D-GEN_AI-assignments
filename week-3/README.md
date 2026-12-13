# Week 3 — Conversation memory

The coding tutor keeps the stateless, shared-array and Map stages runnable alongside the MongoDB implementation. The React workspace uses separate chat IDs and can reopen saved MongoDB histories.

## Run locally

Use Node.js 22.12 or later. Run `npm ci` from `week-3` and copy `.env.example` to `.env` if needed. Set `MEMORY_MODE` to `stateless`, `array`, `map`, or `mongo`. The MongoDB stage also needs `MONGO_URI`.

Set `GEMINI_API_KEY` and `GEMINI_MODEL`, or set `AI_PROVIDER=openrouter`, `OPENROUTER_API_KEY`, and optionally `OPENROUTER_MODEL` (defaults to `openrouter/free`). Run `npm start` and, in a separate terminal, `npm run dev`. Open **http://127.0.0.1:5174**. The proxy uses API port 8002.

| Stage | How to verify |
| --- | --- |
| 01 — Tutor memory | Send two prompts to ID A and one to ID B in each of stateless, array, and Map modes. Prior-message counts should be 0, 0, 0 for stateless, 0, 2, 4 for the shared array, and 0, 2, 0 for Map. Clear A and verify B retains its Map history. |
| 02 — Multi-chat UI | In Map mode, create two chats, send messages, and switch between transcripts. The browser reuses each chat's UUID. Refreshing clears the local chat list. |
| 03 — Persistent history | In MongoDB mode, send a message, restart the API with the same MongoDB URI, reopen the chat, and ask a follow-up. |

The server trace reports mode, prior message count, and model message roles. The model receives the system instruction, the selected history, and the current prompt once. MongoDB retrieves only messages for the requested ID, with creation time and the document ID determining order.

## API

| Method and route | Contract |
| --- | --- |
| `POST /api/tutor/chat` | `{ conversationId, prompt }` → 200 with `{ conversationId, response }`. |
| `DELETE /api/tutor/conversations/:id` | 204 after clearing the selected history in Map or MongoDB mode. The array demo clears its shared array. |
| `GET /api/tutor/config` | 200 with the current mode for the UI. |
| `GET /api/conversations` | MongoDB mode. Returns `[{ id, title, updatedAt }]`, newest activity first. |
| `GET /api/conversations/:id/messages` | MongoDB mode. Returns `{ conversationId, messages: [{ role, content }] }`. |

IDs must contain 1–100 letters, digits, hyphens, or underscores. Invalid inputs return 400. Unknown conversations return 404 on history retrieval. Model failures return 502 and database failures return 500.

## Verification and limits

Run `npm test` and `npm run build`. Tests compare sanitized model inputs across memory stages, exercise per-chat ordering and clear operations, and verify persistence across API and MongoDB connection restarts. The first run can download a MongoDB binary to the ignored repository cache.

The [live browser screenshot](evidence/saved-conversations.png) shows two distinct chats created through OpenRouter. A follow-up in the first chat recalled JavaScript, and its transcript reopened after refreshing the page.

Use synthetic data in this local, single-user exercise. Conversation IDs partition history and provide no authentication. A per-ID queue orders turns within one server process. MongoDB inserts message pairs and upserts metadata through separate operations, with best-effort cleanup on write failure. A crash or database outage can prevent cleanup. Map history disappears on restart, and the stored context grows with each successful turn.
