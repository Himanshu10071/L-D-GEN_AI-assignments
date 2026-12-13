# Week 1 — Gemini and LangChain backends

Six independent assignment modules use one local Express server. The first assignment uses Google's native Gemini SDK, the second uses LangChain's chat model, and the remaining four use LangChain agents.

## Setup

Install Node.js 22 or later. From the repository root, run the following in PowerShell.

```powershell
cd week-1
npm ci
Copy-Item .env.example .env
```

Fill in `GEMINI_API_KEY` and `TAVILY_API_KEY` in `.env`. Set `GEMINI_MODEL` to a Gemini model that your project can use for text generation and function calling. The example selects Gemini 3.1 Flash-Lite. Tavily is needed for career research and external shopping comparisons. The server listens on `127.0.0.1` and uses port 3000 unless `PORT` is set.

To use OpenRouter, set `AI_PROVIDER=openrouter`, `OPENROUTER_API_KEY`, and optionally `OPENROUTER_MODEL` (defaults to `openrouter/free`). A fixed model should support text and function calling. In OpenRouter mode, the support endpoint uses the OpenRouter chat client. Set `AI_PROVIDER=gemini` to demonstrate the native Gemini SDK for Assignment 01.

```powershell
npm start
```

## Endpoints

Send JSON to the following POST routes. Successful requests return HTTP 200 with `{ "response": "..." }`. Invalid fields or malformed JSON return HTTP 400. Upstream failures and empty AI answers return HTTP 502.

| Route | Request body | Behaviour |
| --- | --- | --- |
| `/support/reply` | `{ "customerName": "Rahul", "complaint": "My order arrived damaged", "tone": "professional" }` | Policy-based draft. Tones are `professional`, `friendly`, and `apologetic`. |
| `/interview/evaluate` | `{ "topic": "JavaScript", "difficulty": "beginner", "question": "What is a closure?", "candidateAnswer": "A function that retains its lexical environment" }` | Score out of 10, verdict, strengths, gaps, improved answer, and one follow-up question. Optional `referenceAnswer` adds context. |
| `/career/analyze` | `{ "targetRole": "Backend Developer", "currentSkills": ["Node.js"], "experienceLevel": "Entry-level", "location": "India" }` | Searches recent requirements and returns strengths, gaps, a roadmap, project ideas and retrieved links. `currentSkills` may be empty. Optional `weeksAvailable` overrides the four-week default. |
| `/helpdesk/chat` | `{ "prompt": "When are exams and fees due?" }` | Looks up university policies in fictional starter data and supports multi-topic questions. |
| `/expenses/chat` | `{ "prompt": "Can I spend another INR 8,000?" }` | Uses four deterministic tools for expense totals, category totals, breakdowns and budget status. |
| `/shopping/chat` | `{ "prompt": "Recommend an available 16GB laptop within INR 60,000" }` | Checks the fictional store catalogue, stock, filters, and bundle cost. Uses web search for external offers and labels comparison uncertainty when the model or configuration is ambiguous. |

```powershell
$request = @{ prompt = 'When are the exams and fees due?' } | ConvertTo-Json -Compress
Invoke-RestMethod http://127.0.0.1:3000/helpdesk/chat -Method Post -ContentType 'application/json' -Body $request
```

## Verification

```powershell
npm test
npm run test:live
# Five requests per endpoint
npm run test:live -- sample
# To rerun one endpoint
npm run test:live -- /shopping/chat
```

`npm test` checks the HTTP contracts with test doubles and calls the custom tools directly. It needs no API keys. It verifies pre-invocation validation, upstream error handling, the fictional policy lookup, the INR 13,500 expense total and INR 6,500 remaining balance, inclusive price filters, inventory and bundle handling, and source-link filtering. It also exercises the LangChain agent loop using simulated Gemini and Tavily responses.

`npm run test:live` sends the synthetic requests in [test/cases.js](test/cases.js) through Express and the real providers. It prints status checks and actual tool executions, and writes one local HTML report per route under `test/reports/`. Each report includes the inputs, HTTP status, and response. Review the responses for factual grounding and compare agent logs with the expected tool choice. Scores are illustrative feedback, and the amount of evidence available for market claims depends on the search results.

All seven local tests passed. The [response screenshots](evidence/) record 41 live OpenRouter scenarios across the six endpoints. The initial run passed 37 checks. Three model calls timed out, and a helpdesk reply skipped its lookup. The submitted agent now requires an initial tool call when the task needs evidence. The local integration test verifies that requirement. A follow-up live check hit OpenRouter's capacity limit. Direct Gemini generation returned HTTP 403 because the free tier was unavailable for that project.
