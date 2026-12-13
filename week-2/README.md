# Week 2 — AI in MERN workflows

The study plan assignment extends the course's [StudyPilot starter](https://github.com/mrinal1224/L-D-AI-Engineering-2028-A/tree/0eb096caa6d2386c0c66ba3df59cc6af2d024e56/level3/study-pilot-ai). The interview and project review workspaces have their own pages, routes, controllers, and MongoDB collections. They share the local app shell and model service.

## Run locally

Use Node.js 22.12 or later and a local MongoDB instance or an Atlas test database. Run `npm ci` from `week-2` and copy `.env.example` to `.env` if you do not already have one. Set `MONGO_URI` plus the model provider settings. For Gemini, fill in `GEMINI_API_KEY` and `GEMINI_MODEL`. For OpenRouter, set `AI_PROVIDER=openrouter`, `OPENROUTER_API_KEY`, and optionally `OPENROUTER_MODEL` (defaults to `openrouter/free`). Use a database dedicated to synthetic Week 2 data.

Run `npm run seed` to create the React study goal. Run `npm start` and, in a separate terminal, `npm run dev`. Open **http://127.0.0.1:5173**. If you change API port 8001, update the Vite proxy.

## 01 — Personalized study plan

Open **Plans** and select the seeded React goal. Preview or regenerate, optionally edit the draft, and confirm it. The seed deadline is four UTC dates after the day the seed runs, giving five calendar days and 7.5 hours on that day.

| Method and route | Body or result |
| --- | --- |
| `POST /api/plans/preview` | `{ goalId }` → 200 with `goalId`, `days`, `availableHours`, `goalVersion`, and `generatedPlan`. |
| `POST /api/plans/confirm` | `{ goalId, goalVersion, generatedPlan }` → 201 with a saved plan, including `source: "ai"`. |

JavaScript computes the allowable dates and study hours from the saved goal. The model suggests the schedule. Preview makes no write. Confirm checks the saved goal version and stores the learner-approved draft without a second model call.

## 02 — Interview practice

Open **Interview** to create a profile, generate questions, evaluate an answer, and reopen saved feedback.

| Method and route | Body or result |
| --- | --- |
| `POST /api/profiles` | `{ role, experienceLevel, topics }` → 201. |
| `GET /api/profiles` | 200 with saved profiles. |
| `POST /api/practice/generate` | `{ profileId, questionCount }` → 201 with a saved question set. |
| `POST /api/practice/review` | `{ profileId, question, answer }` → 201 with saved feedback. |
| `GET /api/profiles/:id/reviews` | 200 with the selected profile's feedback history. |

The server loads the role, experience level, and topics from MongoDB. It uses separate prompts for generation and evaluation. Each model call receives its own context. Experience levels are Beginner, Intermediate, and Advanced. Question counts are 1 through 10.

## 03 — Project review dashboard

Open **Project reviews**, save a mock rubric, and enter a synthetic submission. Generate a draft, edit the feedback, and explicitly approve it. The draft and approved version both remain visible when you reload.

| Method and route | Body or result |
| --- | --- |
| `POST /api/rubrics` | `{ title, criteria: [{ name, description }], assignmentInstructions }` → 201. |
| `GET /api/rubrics` | 200 with rubric IDs and titles. |
| `POST /api/submissions` | `{ rubricId, projectName, summary, codeExcerpt? }` → 201. |
| `GET /api/submissions` | 200 with submissions and their review status. |
| `POST /api/submissions/:id/reviews` | 201 with a saved draft. |
| `PATCH /api/reviews/:id/approve` | `{ finalFeedback }` → 200 with the approved review. |
| `GET /api/submissions/:id/reviews` | 200 with saved drafts and approvals. |

The model comments on supplied evidence. The application enforces approval and stores the final feedback separately from the draft. On reads, an approved review determines the displayed submission status if the separate status write fails.

Invalid input returns 400, missing records return 404, stale previews and repeated approvals return 409, provider failures return 502, and database failures return 500.

## Verification

Run `npm test` and `npm run build`. The API tests use a real isolated MongoDB instance and inject model responses. They cover date boundaries, stale previews, persistence, provider failures, and approval. The first test can download a MongoDB binary to the ignored `.mongo-cache` folder at the repository root.

The [study plan preview](evidence/study-plan-preview.png) was generated through OpenRouter. The browser check confirmed a five-day, 7.5-hour preview made no write before approval. Confirmation returned HTTP 201.

The OpenRouter browser checks also generated a question set and saved [interview feedback](evidence/interview-feedback.png). The project workspace saved a model draft and reopened the [instructor-approved review](evidence/approved-project-review.png) after reload.
