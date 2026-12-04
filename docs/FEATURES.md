# Wakeel AI — Product & Features Guide

> **Wakeel (وكيل)** means *agent* or *representative* in Arabic.
> Wakeel AI lets a business (a clinic, salon, restaurant, shop…) create **AI agents** that talk to its
> customers in **Arabic and English**, answer questions from the business's own documents,
> book appointments, create VAT invoices, and hand the chat to a human when needed.

This file explains **what the product does and how each feature works**, written so you can explain it to
anyone. It grows as we build: every feature gets a section when it is finished.
For the day-by-day story of how we built it, see [PROGRESS.md](PROGRESS.md).

---

## 1. The one-minute pitch

"Small businesses in Saudi Arabia get the same questions all day on WhatsApp and their website:
*Are you open on Friday? How much is a cleaning? Can I book for tomorrow?*
Wakeel AI gives them an AI employee. The owner uploads their price list and FAQ, switches on the tools
they want (bookings, invoices, leads), and puts one line of code on their website. The agent answers
from the business's own documents, quotes the source, books real slots, and passes angry or unclear
chats to a human. Every action is logged, risky actions wait for approval, and the owner sees
analytics and usage in a dashboard."

## 2. Who uses it

| User | What they do |
|---|---|
| **Business owner** | Signs up, sets up the business profile, uploads documents, builds agents, sees analytics and usage |
| **Manager** | Handles the inbox, approves risky actions, edits agents |
| **Reviewer** | Reads conversations and logs (read-only) |
| **Customer** (end user) | Chats with the agent on the business website (widget), through the API, or on WhatsApp (mock) |
| **Developer** (of the business) | Uses an API key to call agents from their own systems and receives webhooks |

## 3. Main use cases (the stories)

1. **Answer a question from documents** — A customer asks "How much is teeth whitening?" → the agent
   searches the clinic's price list, answers "750 SAR", and shows *Source: prices.pdf, page 2*.
   If the answer is not in the documents, it says it doesn't know instead of guessing.
2. **Book an appointment** — "Can I come tomorrow at 5?" → the agent checks free slots, books one,
   and confirms. One message can trigger several steps (check → book).
3. **Create an invoice** — the agent makes a PDF invoice with 15% VAT, amounts stored in halalas.
4. **Capture a lead** — the agent saves name, phone and what the customer needs.
5. **Hand over to a human** — angry or unclear messages move the chat to *Needs human*; staff reply
   from the Inbox.
6. **Approval for risky actions** — cancel, refund or discount waits in an *Approvals* queue until a
   manager clicks Approve.
7. **Use as a service** — another company calls `POST /api/v1/agents/:id/run` with an API key and gets
   events like `booking.created` by webhook.

## 4. Feature status

✅ done · 🛠️ in progress · ⏳ planned

| # | Feature | Status | Built on day |
|---|---|---|---|
| F0 | Monorepo, web + mobile + API skeleton, live on Vercel | ✅ | Before Day 1 |
| F1 | Accounts, keys and safe secret handling (`.env`, key checker) | ✅ | 1 |
| F2 | First AI script (Arabic + English answer) | ✅ | 2 |
| F3 | Project skeleton: provider switch, API middleware, health, widget | ✅ | 3 |
| F4 | Businesses, users, login (JWT), roles, data isolation | ⏳ | 4 |
| F5 | Dashboard login, layout, Arabic/English with RTL | ⏳ | 5 |
| F6 | Business profile & settings (hours, Ramadan/Eid timings) | ⏳ | 6 |
| F7 | Knowledge base: upload PDF/DOCX/TXT, FAQs | ⏳ | 7 |
| F8 | Chunking, embeddings, vector index | ⏳ | 8 |
| F9 | RAG search filtered by business | ⏳ | 9 |
| F10 | Support agent: grounded answers with citations, streaming | ⏳ | 10 |
| F11 | Embeddable chat widget | ⏳ | 11 |
| F12 | Conversations + Inbox, Phase 1 deploy | ⏳ | 12 |
| F13 | Tool calling + tool registry | ⏳ | 13 |
| F14 | Agent Builder (name, tone, language, tools) | ⏳ | 14 |
| F15 | Booking tools | ⏳ | 15 |
| F16 | Multi-step agent loop + Action Log | ⏳ | 16 |
| F17 | Invoice (VAT PDF) and Lead tools | ⏳ | 17 |
| F18 | Handover to human | ⏳ | 18 |
| F19 | Approvals queue | ⏳ | 19 |
| F20 | Test playground, Phase 2 deploy | ⏳ | 20 |
| F21 | API keys + public run endpoint | ⏳ | 21 |
| F22 | Signed webhooks | ⏳ | 22 |
| F23 | Usage tracking + plan limits (429) | ⏳ | 23 |
| F24 | Plans page with usage meter | ⏳ | 24 |
| F25 | Analytics | ⏳ | 25 |
| F26 | Safety: rate limit, injection guard, masking, delete-my-data | ⏳ | 26 |
| F27 | Evaluation tests with a score | ⏳ | 27 |
| F28 | Mock WhatsApp channel | ⏳ | 28 |
| F29 | Demo business, README, demo video | ⏳ | 29 |
| F30 | Final launch | ⏳ | 30 |

---

## 5. Features in detail

### F0 — Project skeleton (done)

**What it is:** one GitHub repository that holds every part of the product (a *monorepo*).

| Part | Folder | What it does | Live |
|---|---|---|---|
| Web app (dashboard) | `apps/web` | The website owners log in to. Next.js (a React framework) | https://wakeel-web-sooty.vercel.app |
| Chat widget | `apps/widget` | Chat bubble for business websites. Vite + React, one JS file | Local: http://localhost:5180 (deployed on Day 12) |
| Mobile app | `apps/mobile` | Same product on a phone. Expo + React Native | Run with Expo Go |
| API (backend) | `apps/api` | Node + Express server. All data and AI calls go through here | https://wakeel-api-three.vercel.app/api/health |
| AI package | `packages/ai` | One place that talks to AI models | — |
| Shared package | `packages/shared` | Types (data shapes) used by every app | — |

**Endpoints today:**
- `GET /api/health` → `{ status: "ok" }`, which tells you the server is alive.
- `POST /api/chat` with `{ messages: [...] }` → the AI reply. Without a key it echoes your message back.

**Deploy:** every push to `main` on GitHub redeploys the web app and the API on Vercel automatically.

### F1 — Accounts, keys and secrets (Day 1, done)

**What it is:** the services Wakeel AI depends on, and a safe place to keep their keys.

| Service | Used for | Free? |
|---|---|---|
| GitHub | Code storage + triggers deploys | Free |
| MongoDB Atlas (M0) | Database: businesses, users, chats, document chunks + vectors. Project `wakeel-ai`, cluster `wakeel-cluster` (AWS Mumbai), database `wakeel`, user `wakeel-app` | Free 512 MB, no card |
| Google Gemini | Main AI model + embeddings. Model: `gemini-3.5-flash-lite` | Free tier, no card |
| Groq | Second AI provider (very fast open models). Model: `openai/gpt-oss-120b` | Free tier, no card |
| Cloudinary | Storing uploaded files (PDFs, logos) | Free plan, no card |
| Ollama (optional) | Run AI models on your own PC, no internet needed | Free, uses your disk (keep it on D:) |

**How it works:**
- All keys live in `apps/api/.env`. Git ignores that file, so keys never go to GitHub.
- `apps/api/.env.example` is the template: same variable names, no values. It *is* on GitHub, so a new
  developer knows which keys to get.
- `npm run check:keys` makes one tiny request to each service and prints ✅ or ❌ with the reason.
  It never prints the secret itself.
- In production the same variables are entered in **Vercel → Project → Settings → Environment Variables**,
  not in files.

### F2 — First AI script (Day 2, done)

**What it is:** a small learning script, `packages/ai/scripts/first-ai.ts`, run with `npm run day2`.
It is not a product feature that customers see. It is the first time our code talks to a real AI model,
and it proves the idea the whole product is built on: **a system prompt with the business's facts makes
the model answer like that business's assistant, in the customer's language.**

**What it does:** it sends 7 requests to Gemini (`gemini-3.5-flash-lite`) through the **Vercel AI SDK**
and prints each answer with its token count, temperature and response time:

| Test | What it shows |
|---|---|
| 1. English question + clinic system prompt | "Closed on Fridays… cleaning costs 300 SAR": the facts come from the system prompt |
| 2. Arabic question + same system prompt | The same facts, answered in Arabic |
| 3. Same question, no system prompt | The model invents an answer ("Yes, we are open on Friday!"): a *hallucination* |
| 4. Same creative question at temperature 0 and 1.5 | How temperature changes how varied the answers are |

**Use case it prepares for:** every Wakeel agent (Day 10+) works the same way: system prompt (business facts
and rules) + customer message → answer. Later the facts come from uploaded documents (RAG) instead of
being typed into the prompt.

### F3 — Project skeleton: provider switch, API foundation, widget (Day 3, done)

**What it is:** the base every later feature is built on. The product now has three apps that talk to
each other, an AI layer that can switch companies, and an API that checks its input and handles errors
the same way everywhere.

```
 Business website                 Owner's browser
 ┌──────────────────┐            ┌──────────────────┐
 │  Chat widget     │            │  Dashboard       │
 │  apps/widget     │            │  apps/web        │
 └────────┬─────────┘            └────────┬─────────┘
          │ POST /api/chat                │ GET /api/health
          ▼                               ▼
 ┌────────────────────────────────────────────────────┐
 │  API  apps/api  (Express)                          │
 │  requestContext → cors → json → route → errors     │
 └───────┬───────────────────────────────┬────────────┘
         │ ai.chat(messages)             │ ping
         ▼                               ▼
 ┌──────────────────────┐        ┌──────────────────┐
 │ packages/ai          │        │ MongoDB Atlas    │
 │ AI_PROVIDER switch:  │        │ wakeel-cluster   │
 │ gemini│groq│ollama│  │        └──────────────────┘
 │ echo                 │
 └──────────────────────┘
```

**What works now (try it with `npm run dev`):**

| Part | Address | What you see |
|---|---|---|
| Dashboard | http://localhost:3000 | "System status" card: API, AI provider + model, database, each with a green/amber/red dot |
| Widget test page | http://localhost:5180 | Pretend clinic website with the chat bubble. Ask in Arabic or English |
| API health | http://localhost:4000/api/health | JSON: status, environment, uptime, AI provider/model, DB status + latency |
| API chat | `POST http://localhost:4000/api/chat` | `{ reply, provider, model, usage: {input/output/total tokens}, ms }` |

**Switch the AI provider:** change one line in `apps/api/.env`, then restart the API:
```
AI_PROVIDER=gemini   # Google, gemini-3.5-flash-lite
AI_PROVIDER=groq     # Groq, openai/gpt-oss-120b
AI_PROVIDER=ollama   # a model on your own PC (Ollama must be installed and running)
AI_PROVIDER=echo     # no AI: repeats the message. Free and instant, good for testing the UI
```

**Errors are always the same JSON shape**, so every frontend handles them in one place:
```json
{ "error": { "code": "validation_error", "message": "The request body is invalid",
             "requestId": "1286dc63-…", "details": [{ "field": "messages", "message": "send at least one message" }] } }
```

| Situation | HTTP | `code` |
|---|---|---|
| Body fails the zod schema (empty message, wrong role, too long) | 400 | `validation_error` |
| Body isn't JSON at all | 400 | `invalid_json` |
| Body bigger than 100 KB | 413 | `payload_too_large` |
| Unknown URL | 404 | `not_found` |
| AI company busy or rate-limiting | 503 | `ai_busy` |
| AI company failed (bad key, model closed, Ollama not running) | 502 | `ai_provider_error` |
| Bug in our code | 500 | `internal_error` (details only in our logs) |

**Known limits (fixed on later days):** answers are invented, because the AI has no business data yet
(RAG, Days 8–10). Replies arrive all at once, not streamed (Day 10). The widget isn't deployed yet (Day 12).
