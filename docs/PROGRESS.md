# Wakeel AI — Build Log & Learning Journal

This file traces **what we built, day by day, and why**. Each day has:
- **What we did**: the actual changes
- **How it works**: the logic in plain words
- **Concepts**: the ideas to learn that day
- **Say it like this**: a short answer for when someone asks you about it

The product and feature descriptions are in [FEATURES.md](FEATURES.md).

---

## Part A — The big picture (read this first)

### A1. What is MERN?

MERN is four tools that together make a full web app, all in **JavaScript/TypeScript**:

| Letter | Tool | Job in Wakeel AI | Simple picture |
|---|---|---|---|
| **M** | **MongoDB** | Database: stores businesses, users, chats, documents | The filing cabinet |
| **E** | **Express** | Web server framework: receives requests, runs logic, returns JSON | The receptionist |
| **R** | **React** | Builds the screens the user clicks (dashboard, widget) | The shop front |
| **N** | **Node.js** | Runs JavaScript on the server (Express runs inside Node) | The building the receptionist works in |

**One request, start to finish** (example: an owner opens the Inbox):

```
Browser (React)  ──HTTP GET /api/conversations──▶  Express route (Node)
                                                    │ checks the login token (JWT)
                                                    │ asks MongoDB: conversations where businessId = this owner's business
                                                    ▼
Browser shows the list  ◀──────── JSON ──────────  MongoDB returns documents
```

The browser never touches the database directly. It always goes through the API, which checks who you
are and what you are allowed to see.

**How our project maps to MERN:**
- `apps/api`: **Express + Node** (the "E" and "N")
- `apps/web`: **React**, using Next.js, a framework built on React (the "R"). It will be the dashboard.
- `apps/mobile`: **React Native** (React for phones)
- **MongoDB Atlas**: the "M", a cloud-hosted MongoDB (we connect from Day 4)
- `packages/shared`: TypeScript types that describe the data, so the frontend and backend agree on its shape

**Why TypeScript?** It is JavaScript with types. If the API returns `{ reply: string }` and the web app
reads `reply.text`, TypeScript shows the mistake before you run the code.

**Why a monorepo?** All parts live in one repository. One `npm install` sets up everything, shared
code is imported like a package (`@wakeel/shared`), and one push deploys everything.

### A2. How the AI part works (the whole idea in one page)

**LLM (Large Language Model):** a model such as Gemini or Llama that predicts the next words of text.
You send it text, and it sends text back. It does not know *your* business: it only knows what it
learned in training, plus whatever you put in the message.

**The four ideas this project is built on:**

1. **Prompt + system prompt.** The *system prompt* is hidden instructions ("You are the assistant for
   Al Noor Dental Clinic. Answer in the customer's language. Be brief."). The *user prompt* is the
   customer's message. The model reads both.

2. **RAG (Retrieval-Augmented Generation)** lets the AI answer from the business's own documents:
   - When a PDF is uploaded, we cut it into small pieces (**chunks**).
   - Each chunk is turned into an **embedding**: a list of numbers that captures its *meaning*.
     Texts with similar meaning get similar numbers, even across Arabic and English.
   - When a customer asks something, we embed the question and find the closest chunks
     (**vector search** in MongoDB Atlas), only inside *that* business's data.
   - We paste those chunks into the prompt: "Answer ONLY from these sources. If the answer is not there,
     say you don't know." This is called **grounding**, and it stops the model making things up.

3. **Tool calling (agents).** We describe functions to the model, such as
   `checkAvailability(date)` and `createBooking(...)`. The model does not run code. It replies
   "please call `checkAvailability` with date = tomorrow". **Our server** runs the function, gives the
   result back to the model, and the model continues. Repeating *think → act → observe* is the
   **agent loop**.

4. **Guardrails.** Because the AI can take actions, we add safety around it: every tool call is logged,
   risky actions wait for human approval, inputs are validated with schemas (zod), phone numbers are
   masked in logs, and attempts to trick the model ("ignore your instructions…") are refused.

**Provider-agnostic design.** Our code talks to one interface (`AIProvider` in `packages/ai`).
Which model actually runs (Gemini, Groq or Ollama) is chosen by `AI_PROVIDER` in `.env`. If one service
is down or too expensive, we change one line and nothing else in the code changes.

### A3. Where things run

| Piece | Local (your PC) | Production |
|---|---|---|
| Web | `npm run dev:web` → localhost:3000 | Vercel (free Hobby plan) |
| API | `npm run dev:api` → localhost:4000 | Vercel serverless function |
| Mobile | `npm run dev:mobile` → Expo Go on your phone | Store builds come later |
| Database | MongoDB Atlas (cloud) | Same Atlas cluster |
| AI | Gemini / Groq APIs (cloud), or Ollama locally | Gemini / Groq |

Disk rule for this machine: **all installs and caches go on D:**. The npm cache is `D:\npm-cache`,
global tools go to `D:\npm-global`, and the project is `D:\Learning\WakeelAI`.

---

## Part B — Decisions log

| Date | Decision | Why |
|---|---|---|
| 2026-12-03 | npm workspaces monorepo (`apps/*`, `packages/*`) | One install, shared types, one repo |
| 2026-12-03 | Deploy API on **Vercel** (the plan says Render) | Already live and free. Same GitHub push deploys both apps. We can still move to Render if we need long-running jobs |
| 2026-12-03 | Dashboard is **Next.js** in `apps/web` (the plan says React + Vite) | Next.js *is* React, and it was already set up and deployed. To be confirmed on Day 3 |
| 2026-12-03 | Mobile app with **Expo** | Fastest way to run React Native on a real phone, free |
| 2026-12-03 | Gemini as default AI, Groq as second, Ollama optional | All free without a card |
| 2026-12-03 | Use the **Vercel AI SDK** (`ai` + `@ai-sdk/google`) to call models | One API for every provider: switching Gemini → Groq → Ollama later means changing the provider line, not the whole code |
| 2026-12-03 | Default Gemini model `gemini-3.5-flash-lite` (not `gemini-2.5-flash`) | Google closed 2.5 Flash to new users. 3.5 Flash-Lite is fast, free, and was the only Flash model not overloaded when tested |

---

## Part C — Daily log

| Day | Task | Status |
|---|---|---|
| 0 | Monorepo skeleton + Vercel deploy | ✅ Done |
| 1 | Accounts and keys | ✅ Done |
| 2 | First AI script (Arabic + English) | ✅ Done |
| 3 | Project skeleton + provider switch | ⏳ |
| 4–30 | See the 30-day plan | ⏳ |

### Day 0 — Monorepo skeleton and deployment (2026-12-03) ✅

**What we did**
- Created the monorepo: `apps/web` (Next.js), `apps/mobile` (Expo), `apps/api` (Express),
  `packages/ai`, `packages/shared`.
- API routes `GET /api/health` and `POST /api/chat`.
- Pushed to GitHub `abeelmazhar/WakeelAI` and deployed the web app and API as two Vercel projects
  from the same repo. Every push to `main` redeploys both.

**How it works**
- `apps/api/src/app.ts` creates the Express app and attaches the routes. `src/server.ts` starts it on
  port 4000 locally. On Vercel, `api/index.ts` exports the same app as a *serverless function*: Vercel
  starts it when a request arrives, so there is no always-on server to pay for.
- `packages/ai` has `createAIProvider()`. With a `GEMINI_API_KEY` it calls Gemini. Without one it
  returns an "echo" reply, so the whole system still runs end to end.

**Concepts**: monorepo, workspaces, REST endpoint, JSON, serverless, CI/CD (push → auto deploy).

**Say it like this**
> "It's a TypeScript monorepo: a Next.js dashboard, an Expo mobile app and an Express API, sharing
> types through a shared package. Each push to main deploys automatically to Vercel."

### Day 1 — Accounts and keys (2026-12-03) ✅

**Goal from the plan:** create accounts for GitHub, MongoDB Atlas, Gemini, Groq and Cloudinary.
Done when all keys are saved in a local `.env` and the repo is on GitHub.

**What we did**
- ✅ GitHub repo, already done on Day 0.
- ✅ Node.js v24 (current LTS) is installed.
- ✅ `apps/api/.env.example`: a template listing every key the project needs, with a link showing
  where to get each one.
- ✅ `apps/api/.env`: your real, private file. It was created from the template and already has a random
  `JWT_SECRET`. Git ignores it.
- ✅ `npm run check:keys` (`apps/api/scripts/check-keys.ts`) tests every key with one small request.
- ✅ Added the MongoDB driver (`mongodb` package) to the API.
- ✅ Fixed the product wording: Wakeel AI is "AI agents for businesses", not a legal assistant.
- ✅ Accounts created and all keys saved; `npm run check:keys` shows everything ✅.
  - **MongoDB Atlas**: new project `wakeel-ai` (kept apart from `umrah-trip-planner`, because Atlas allows one free cluster per project), free M0 cluster `wakeel-cluster` on AWS Mumbai, database user `wakeel-app` with read/write, and your current IP allowed.
  - **Gemini** `gemini-3.5-flash-lite`, **Groq** `openai/gpt-oss-120b`, and **Cloudinary**.

**How it works**
- When the API starts, Node reads `.env` (`--env-file-if-exists=.env`) and puts each line into
  `process.env`. The code reads `process.env.GEMINI_API_KEY` and so on, so the key is never written
  in the code itself.
- The checker sends one request to each service:
  - **MongoDB**: connects and sends `ping` to the database.
  - **Gemini**: lists the models your key can use and checks that `GEMINI_MODEL` is among them.
  - **Groq**: the same check, using its OpenAI-compatible `/models` endpoint.
  - **Cloudinary**: calls its `/ping` admin endpoint with your key and secret (Basic auth).
  - **JWT secret**: checks it is at least 32 characters long.

  It prints only ✅/❌ and a reason, never the key, so it is safe to show the output to anyone.

**Problems we hit (and what they teach)**
- *"bad auth: Authentication failed"*: the connection string still had the placeholders `<db_username>` / `<db_password>`, and no database user existed yet. A MongoDB string is `mongodb+srv://USER:PASSWORD@HOST/...`, so both parts must be real values with no `< >`. The good news hidden in that error: the network part already worked, because the server answered.
- **Groq model not found**: the model we first picked, `llama-3.3-70b-versatile`, is no longer offered. Model lists change, so the checker asks the provider for its live list instead of trusting a hard-coded name. We switched to `openai/gpt-oss-120b`. Your Groq list also has `allam-2-7b` (an Arabic model from SDAIA) and `llama-prompt-guard` (detects prompt-injection attempts, useful on Day 26).
- **Atlas IP access list**: Atlas blocks every IP until you allow it. Right now only your PC is allowed. Before the live Vercel API uses the database (Day 12), we add `0.0.0.0/0` (anywhere), because Vercel servers have no fixed IP. The username and password still protect the data.

**Concepts**
- **API key**: a long secret string that identifies *you* to a service, like a password for programs.
  Anyone who has it can use your account and quota.
- **Why `.env` stays out of GitHub**: GitHub repos get copied, forked and scanned by bots that search for
  leaked keys within minutes. A leaked key means someone else uses your quota, or your database is
  read or deleted. So secrets live in `.env` (ignored by git), and only `.env.example` (names, no values)
  is committed.
- **Environment variables**: settings given to a program from outside its code. The same code
  runs locally with your `.env` and on Vercel with the values set in the Vercel dashboard.
- **If a key leaks**: revoke it on the service's website straight away and create a new one.
  Deleting it from GitHub is not enough, because the git history still has it.

**Say it like this**
> "All secrets come from environment variables. Locally that's a git-ignored `.env`, in production
> it's Vercel's encrypted env settings. The repo only has `.env.example` so new developers know which
> keys they need, and a `check:keys` script verifies every integration without printing secrets."

### Day 2 — First AI script (2026-12-03) ✅

**Goal from the plan:** a small Node file that asks Gemini a question through the Vercel AI SDK, once in
English and once in Arabic. Done when the terminal prints both answers.

**What we did**
- Installed the **Vercel AI SDK**: `ai` (the main library) and `@ai-sdk/google` (the Gemini connector) in
  `packages/ai`. Installed through the npm cache on D:.
- Wrote `packages/ai/scripts/first-ai.ts`. Run it with `npm run day2` from the project root.
- Switched the default model to `gemini-3.5-flash-lite` (see the problems below).
- Made `check:keys` stronger: it now sends a real one-word request to Gemini instead of only reading the
  model list.

**Real output (shortened)**
```
1. English + system prompt
Q: Are you open on Friday? And how much is a cleaning?
A: No, we are closed on Fridays ... Teeth cleaning costs 300 SAR.
   tokens → input 98 · output 38 · total 136 | temperature 0.2 | 941 ms

2. Arabic + same system prompt
Q: هل أنتم مفتوحون يوم الجمعة؟ وكم سعر تنظيف الأسنان؟
A: عذراً، نحن مغلقون يوم الجمعة ... سعر تنظيف الأسنان هو 300 ريال سعودي.
   tokens → input 103 · output 55 · total 158

3. Same question WITHOUT system prompt
A: Yes, we are open on Friday! ... it depends on what kind of cleaning ...   ← invented!
   tokens → input 14 · output 82

4. Coffee-shop name: temperature 0 → "Sand & Sip", "Qahwa + Co." · temperature 1.5 → "Sahm", "Kafoor"
```

**How it works (the code in 4 lines)**
```ts
const google = createGoogleGenerativeAI({ apiKey });           // connector + your key
const model  = google("gemini-3.5-flash-lite");                 // which model
const result = await generateText({ model, system, prompt, temperature });
console.log(result.text, result.usage);                         // answer + token counts
```
`generateText` builds the HTTP request to Google, waits for the full answer, and returns the text and the
token usage. The SDK hides the differences between providers, which is why we use it.

**Concepts**
- **Prompt:** the text you send: the customer's question.
- **System prompt:** instructions sent along with every request that the customer never sees: who the
  assistant is, the business facts, and the rules ("reply in the customer's language", "max 2 sentences").
  Test 3 shows what happens without one: the model doesn't know the clinic, so it *makes up* an answer
  that sounds confident and is wrong. That is called a **hallucination**, and preventing it is the main
  job of RAG (Days 8–10).
- **Tokens:** models don't read letters or words, they read *tokens*, which are small pieces of words.
  "cleaning" may be 1 token, and an Arabic word is often 2–3. Everything is measured in tokens:
  - **Input tokens** = system prompt + question. Our system prompt alone is ~85 tokens, sent on *every* message.
  - **Output tokens** = the answer.
  - Free-tier limits and paid prices are counted per token, and each model has a maximum (*context window*).
  - The Arabic answer used 55 output tokens vs 38 for English, for the same meaning. Arabic is usually more
    expensive per sentence.
- **Temperature:** controls randomness when the model picks the next token.
  - **0–0.3** = predictable, factual. Use it for customer support, prices and bookings.
  - **1+** = creative, varied. Use it for names, marketing ideas, brainstorming.
  - Our run showed that **temperature 0 is not a 100% guarantee**: it gave two different names. Hosted
    models run on shared servers, so tiny differences happen. "Predictable" does not mean "identical".
- **Latency:** each answer took about 0.5–1 second. Later we will *stream* replies (Day 10), so the customer
  sees words appear right away instead of waiting.

**Problems we hit (and what they teach)**
- *"This model models/gemini-2.5-flash is no longer available to new users"* (HTTP 404). The model was
  still in the list, so Day 1's `check:keys` said it was fine. **Lesson:** a model list tells you a model
  exists, not that *you* may use it. The checker now sends a real tiny request.
- When we tested other models, `gemini-3.5-flash` and `gemini-flash-latest` returned **503 "high demand"**:
  free tiers share busy servers. This is why Day 3 makes the provider switchable: if Gemini is busy, the
  same code can use Groq.

**Say it like this**
> "Every AI call is: a system prompt with the business's rules and facts, plus the customer's message,
> sent through the Vercel AI SDK so the provider can be swapped. We keep temperature low for support so
> answers stay factual, and we track input and output tokens per call, because that's what quota and cost
> are measured in. Without business data in the prompt the model hallucinates, which is why the product
> is built on RAG."
