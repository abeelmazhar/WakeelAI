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
| F4 | Businesses, users, login (cookie sessions), roles, data isolation + login/register/dashboard pages | ✅ | 4 |
| UI | Design system "Emerald & Gold" (light + dark, dashboard + widget) | ✅ | 4+ |
| F5 | Dashboard layout with sidebar, Arabic/English with RTL | ✅ | 5 |
| F6 | Business profile & settings: logo, hours, Ramadan/Eid timings, default language | ✅ | 6 |
| F7 | Knowledge base: upload PDF/DOCX/TXT (text extracted per page), FAQs | ✅ | 7 |
| F8 | Knowledge made searchable: chunks, Gemini embeddings, Atlas vector index | ✅ | 8 |
| F9 | Semantic search (RAG retrieval) filtered by business, "Test search" tab | ✅ | 9 |
| F10 | Support agent: grounded answers with citations, streaming, "I don't know", Agents page | ✅ | 10 |
| F11 | Embeddable chat widget: one script tag, branding, RTL, streaming, allowed websites | ✅ | 11 |
| F12 | Conversations saved + Inbox page, Phase 1 deploy (live API with database + Gemini) | ✅ | 12 |
| F13 | Tool calling + tool registry (first tool: opening hours) | ✅ | 13 |
| F14 | Agent Builder (name, avatar, tone, language, instructions, tools) | ✅ | 14 |
| F15 | Booking tools + Bookings page (services, free times, book, cancel) | ✅ | 15 |
| F16 | Multi-step agent loop + Action Log (one message can check, then book) | ✅ | 16 |
| F17 | VAT invoice (PDF with QR) and lead tools + Invoices & leads page | ✅ | 17 |
| F18 | Handover to a human: Needs human, take over and reply from the Inbox, replies shown in the widget | ✅ | 18 |
| F19 | Approvals for risky actions: the agent's cancel waits for Approve or Reject; the customer is told in the chat | ✅ | 19 |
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
| Chat widget | `apps/widget` | Chat bubble for business websites. Vite + React, one JS file | https://wakeel-web-sooty.vercel.app/widget.js |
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

---

### F4: Accounts, login, roles and data isolation (Day 4, done)

**What it is:** a business signs up, becomes a **tenant** (one customer of Wakeel AI), and its owner adds
a team. Everyone logs in with email + password. Each person only ever sees **their own business's** data,
and what they can do depends on their **role**.

**The story (use case):**
1. Sara owns *Al Noor Dental*. She opens the dashboard, clicks **Create a business account**, and enters
   the clinic name, her name, email and password. She is now the **Owner**.
2. She adds Huda as **Manager** (runs the daily work) and Ali as **Reviewer** (views, and later approves
   AI actions).
3. Ali logs in. He sees the team, but there's no "Add member" form, and the API refuses if he tries anyway.
4. Omar, who owns *Riyadh Auto Parts*, signs up too. He sees **only** his own team. Even if he guesses one
   of Sara's user IDs, the API answers "not found".

**Roles**

| Role | Can do today | Will also do (later days) |
|---|---|---|
| **Owner** | Everything; add team members | Billing/plan, API keys, delete the business |
| **Manager** | View the team | Knowledge base, agents, bookings, invoices |
| **Reviewer** | View the team; approve or reject AI actions (Day 19) | |

**How login works (cookies, not JWT):**

```
 Browser                      Dashboard (Next.js :3000)          API (Express :4000)        MongoDB
   │ POST /api/auth/login ─────▶ rewrite /api/* ────────────────▶ check password (bcrypt)
   │                                                              create random token ──────▶ sessions
   │                                                              { _id: sha256(token) }
   │ ◀── Set-Cookie: wakeel_sid=<token>; HttpOnly; SameSite=Lax ◀─┘
   │
   │ GET /api/team  (browser adds the cookie by itself)
   │ ───────────────────────────▶ ─────────────────────────────▶ requireAuth:
   │                                                              sha256(cookie) → session → user
   │                                                              req.auth = { businessId, role }
   │                                                              users.find({ businessId }) ───▶ users
   │ ◀────────────────────── JSON: only MY business's members ◀──┘
```

**What works now (try it with `npm run dev`):**

| Page / endpoint | Who | What it does |
|---|---|---|
| http://localhost:3000/en/register | anyone | Creates a business + its Owner, logs you in |
| http://localhost:3000/en/login | anyone | Email + password → dashboard |
| http://localhost:3000/en/dashboard | logged in | Business name, your role, team list; Owner sees "Add a team member" |
| `POST /api/auth/register` | anyone | 201 + cookie |
| `POST /api/auth/login` | anyone | 200 + cookie, or 401 "Email or password is incorrect" |
| `POST /api/auth/logout` | anyone | Deletes the session in the DB, clears the cookie (204) |
| `GET /api/auth/me` | logged in | `{ user, business }` |
| `GET /api/team` · `GET /api/team/:id` | any role | Members of **your** business only |
| `POST /api/team` | Owner | Add a member with a role and a temporary password |

**Security rules built in**

| Rule | Why |
|---|---|
| Passwords stored as **bcrypt** hashes (cost 10) | A stolen database doesn't reveal passwords, and guessing is slow |
| Session cookie is **HttpOnly** | Page JavaScript can't read it, so an XSS bug can't steal the login |
| Cookie is **SameSite=Lax** + API checks the **Origin** header | Another website can't make your browser act as you (CSRF) |
| Only the **hash** of the session token is in the DB | A DB leak doesn't leak usable sessions |
| Logout **deletes** the session row | A copied cookie stops working immediately |
| `businessId` comes from the **session**, never from the request | You can't ask for another business's data |
| Another business's record → **404**, not 403 | We don't even confirm it exists |
| Same error for "unknown email" and "wrong password", same timing | Attackers can't find out which emails have accounts |
| Unique index on `users.email` | Two signups at the same moment can't create duplicate accounts |
| Sessions expire after 7 days (MongoDB **TTL index** deletes them) | Old logins don't live forever |

**Errors added**

| Situation | HTTP | `code` |
|---|---|---|
| No cookie / expired / logged out | 401 | `unauthorized` |
| Wrong email or password | 401 | `invalid_credentials` |
| Your role isn't allowed | 403 | `forbidden` |
| Logged-in POST from another website | 403 | `bad_origin` |
| Email already has an account | 409 | `email_taken` |
| Database not configured on this server (e.g. Vercel today) | 503 | `db_not_configured` |

**Proof:** `npm run test:day4` (API must be running) runs 24 checks with two real businesses and cleans
up after itself. All 24 pass.

**Known limits (later days):** no "forgot password" or email invites yet; no login rate limit yet
(Day 26); team members can't be removed or have their role changed yet. Login doesn't work on the
Vercel site until the database is connected there (Day 12).
*(Since Day 5 every page also exists in Arabic: replace `/en/` with `/ar/`.)*

### UI — Design system "Emerald & Gold" (after Day 4, done)

**What it is:** one visual identity for everything a business owner or a customer sees: the website,
login/register, the dashboard and the chat widget, in light and dark mode.

| Piece | What it gives |
|---|---|
| Colours | **Emerald** (`brand`) for actions and trust, **desert gold** for small highlights, deep green "night" for sidebars, warm off-white background |
| Light / dark | Follows the device setting automatically; only six semantic colours change |
| Shared components | Logo, inputs, selects, 4 button styles, error/success boxes, cards, icons |
| Arabic touch | 8-point star pattern on the dark panels, IBM Plex Sans Arabic font |
| Widget | Same colours inside its sealed shadow root: gradient bubble, header with avatar, typing dots |

**Why it matters for a customer:** a clinic owner judges trust in seconds; a consistent, calm look
(and the same look in their own website's widget) makes the product feel reliable.

### UI — Fast loading with cached data (after Day 10, done)

**What it is:** every dashboard page shows its title and layout immediately; only the parts still
waiting for the server show grey "skeleton" shapes. Pages you already opened appear instantly, and
changes (a new team member, a renamed business, a new FAQ) show at once everywhere, including the
sidebar, without reloading.

**How (for developers):** TanStack Query. One hook per API call in `apps/web/src/queries/`, cache keys in
`queries/keys.ts`, the provider in `lib/QueryProvider.tsx`, skeletons in `components/ui.tsx`.

**Why it matters for a customer:** the dashboard feels quick on a slow phone connection, and nothing
flashes blank or jumps when data arrives.

### F5: Arabic & English dashboard with right-to-left layout (Day 5, done)

**What it is:** the whole dashboard (home page, login, register, the logged-in area) works in
**Arabic and English**. In Arabic the layout is **mirrored** (right-to-left), as Arabic readers expect.

**The story (use case):**
1. Sara's phone is set to Arabic. She opens the Wakeel link and lands on **`/ar`**: Arabic text, menu on
   the right, without choosing anything.
2. She registers. A too-short password shows **"قصير جدًا (الحد الأدنى 8 أحرف)"** under the field.
3. In the dashboard, the sidebar is on the right; the team card says **"عضوان"** (two members, Arabic's
   dual form). Her English-speaking manager's name "Huda Al-Harbi" displays correctly inside Arabic
   sentences.
4. Her manager prefers English and clicks **English** in the sidebar: the same page flips to left-to-right
   instantly. Next time he opens the site it remembers English (cookie).

**What works now**

| Feature | Details |
|---|---|
| Language in the URL | `/en/...` and `/ar/...`; links can be shared in either language |
| Automatic choice | Last choice (cookie `wakeel_lang`), else the browser's language, else English |
| Switch | "العربية / English" button on the home page, login/register and the dashboard (desktop + mobile) |
| Full RTL | Sidebar, mobile drawer, forms, icons and arrows mirror; emails stay left-to-right |
| Main layout | Sidebar (business, menu, language, user, logout) + mobile top bar and drawer; future pages plug in |
| Protected routes | `/{lang}/dashboard` sends logged-out visitors to `/{lang}/login`, in their language |
| Errors in Arabic | Login/register/team errors and field errors in the page's language |
| Correct Arabic plurals | 0, 1, 2, 3–10, 11–99, 100+ each have their own form |
| SEO | Translated page title/description; search engines told both languages exist |

**Proof:** `npm run test:day5` (16 checks: translations complete, plurals, redirects, cookie,
`lang`/`dir` in the HTML, protected route, translatable API errors) + `npm run test:day4` still 24/24.

**Known limits (later days):** the chat widget's own language setting comes with the Agent Builder
(Day 14) and the business's default language with Settings (Day 6). Dates and currency formatting
(`Intl`) arrive with bookings and invoices. Dark/light mode follows the device; there's no manual
toggle yet.


### F6: Business profile & settings, with Ramadan and Eid hours (Day 6, done)

**What it is:** a **Settings** page where the owner describes the business: name, type, city, phone,
logo, the language the AI agent starts in, **weekly opening hours** (split shifts and after-midnight
shifts), and **special periods** such as Ramadan, Eid al-Fitr, Eid al-Adha, National Day and Founding
Day. Everything is saved to MongoDB and comes back exactly the same after a reload. The AI agent
(Day 10+) will read these settings to answer "are you open now?".

**The story (use case):**
1. Sara runs a dental clinic in Riyadh. She opens **Settings**, picks "Clinic", "Riyadh", types her
   phone as `055 123 4567` and uploads her logo. The logo appears in the sidebar at once.
2. Her clinic opens 09:00–13:00 and 16:00–22:00 (a split day), Friday evening only. She sets Sunday and
   clicks **"Copy Sunday to Mon–Thu"**.
3. She clicks **"Suggest Ramadan & Eid dates"**. Wakeel adds Ramadan (29 days, from the Umm al-Qura
   calendar) with 10:00–16:00 and 21:00–**02:00** (marked "+1 next day"), and both Eids as closed.
4. The preview on the right shows "what customers will hear" for the next 7 days, with Gregorian and
   Hijri dates, and she checks a date in Ramadan. She saves; her phone comes back as `+966551234567`.
5. Her reviewer colleague opens the same page: he can see everything but can't edit.

**What works now**

| Feature | Details |
|---|---|
| Profile | Name, type (12 kinds), city (18 Saudi cities + "Other"), phone, default language (Arabic/English) |
| Logo | PNG/JPEG/WebP up to 2 MB, checked by its real bytes, stored on Cloudinary (free), resized to 512 px |
| Weekly hours | Open/closed per day, up to 3 shifts a day, shifts that end after midnight |
| Special periods | Ramadan, Eid al-Fitr, Eid al-Adha, National Day, Founding Day, custom; closed or own shifts |
| Date suggestions | Ramadan/Eid dates from the Umm al-Qura calendar for the next 400 days |
| Live preview | Next 7 days + any date, open-now badge, in Saudi time (Asia/Riyadh) |
| Validation | Same zod schema in the browser and the API; errors shown under the exact field, in Arabic or English |
| Roles | Owner and manager can edit; reviewer sees a read-only page |
| Safety | The business comes from the login session (no id in the URL); unknown fields are ignored |

**Validation rules:** a shift must end after it starts (unless it crosses midnight, and then only the
last shift of the day may); shifts can't overlap; an open day needs a shift; a period's end date can't
be before its start, it can't be longer than 60 days, and periods can't overlap; a custom period needs a
name; "Other" city needs a name; the phone must be a Saudi number.

**Proof:** `npm run test:day6` (41 checks: defaults, save and reload, nested validation errors and their
paths, roles, isolation between businesses, CSRF, logo upload/type/size/delete, hours in Ramadan,
after-midnight shifts, date suggestions) + `test:day4` 24/24 and `test:day5` 16/16 still pass.

**Known limits (later days):** the agent starts using these hours on Day 10+ and bookings (Day 15) will
respect them. Suggested Ramadan/Eid dates follow the Umm al-Qura calendar; the official start depends on
the moon sighting, so the owner can adjust them. One time zone (Saudi Arabia) for now.

### F7: Knowledge base: documents and FAQs (Day 7, done)

**What it is:** a **Knowledge** page where the business gives the AI agent its information. Two kinds:
1. **Documents:** upload the files you already have (price list PDF, policies in Word, a text file).
   Wakeel keeps the original file and **extracts its text, page by page**.
2. **FAQs:** short question/answer pairs typed in the dashboard for what customers ask most.

From Day 8 this text is cut into chunks and turned into vectors, so the agent can search it and answer
with a citation ("clinic-guide.pdf, page 2").

**The story (use case):**
1. Sara drags her clinic's patient guide (`دليل المرضى.pdf`, one English and one Arabic page) and a Word
   FAQ onto the page. Each shows "Uploading and reading the text…", then appears in the list with
   "2 pages · 319 characters · Text ready".
2. She clicks **View text**: page 1 in English, page 2 in Arabic, in the right reading order. That is
   exactly what the AI will read.
3. She uploads a scanned PDF by mistake: it's saved but marked **"No text found"**, with an explanation.
4. She uploads the guide again under another name: *"This file is already uploaded as «دليل المرضى.pdf»"*.
5. She adds an FAQ: "هل تقبلون تأمين التعاونية؟" → "نعم، نقبل التعاونية وبوبا."
6. Her reviewer can read everything and download files, but can't upload, edit or delete.

**What works now**

| Feature | Details |
|---|---|
| Upload | Drag & drop or choose files; several at once, each with its own progress/error row |
| File types | PDF, Word (.docx), text (.txt/.md); checked by their **bytes**, not their name |
| Text extraction | PDF per page (page numbers kept for citations), DOCX, TXT (UTF-8 or old Windows Arabic) |
| Arabic PDFs | Rebuilt in reading order, letter shapes normalised, floating marks removed |
| Documents list | Type, name (Arabic names kept), pages, characters, size, date, uploader, status |
| Text viewer | Side panel with the extracted text page by page, each line in its own direction |
| Download | The original file, through the API (login checked), with its real name |
| Safety | 4 MB per file, 50 documents, 300 pages; duplicates refused; broken/locked PDFs explained |
| FAQs | Add, edit, delete; up to 200; same validation in the browser and the API |
| Roles & tenants | Owner/manager edit, reviewer reads; other businesses get 404 |

**Proof:** `npm run test:day7` (44 checks) + Days 4–6 still pass (24 + 16 + 41).

**Known limits (later days):** scanned PDFs need OCR (not yet; they are flagged "No text found").
Text in tables and multi-column PDFs may come out in a simple line order. (Day 8 made the text
searchable, see F8.) On Vercel, files are only kept once the Cloudinary keys are added there (the text
is saved either way).

### F8: Knowledge made searchable: chunks, embeddings, vector index (Day 8, done)

**What it is:** everything in the knowledge base is now **searchable by meaning**. Each document is cut
into small pieces (**chunks**), and each piece gets an **embedding**: 768 numbers that describe what it
means. Atlas stores them with a **vector index**, so a question like "كم سعر زراعة الأسنان؟" finds
"Dental implant with crown: 5,500 SAR" even with no words in common. Day 9 builds the search on top, and
Day 10 the agent's answers.

**The story (use case):**
1. Sara uploads `smile-care-clinic-guide.pdf` (6 pages). A few seconds later it shows **"Searchable ·
   11 chunks"**.
2. She opens **View text → Chunks**: chunk 3 is "Services and prices… Dental implant with crown: 5,500
   SAR…", page 2, 959 characters, with the start of its vector `[0.0255, -0.0014, …762 more]`.
3. Her FAQ Word file and the FAQs she typed are searchable too (one chunk per FAQ). Editing an FAQ
   updates its chunk; deleting a document or FAQ removes its chunks.
4. Documents she uploaded before Day 8 show **"Not searchable yet"**; one click on **"Make searchable"**
   indexes them.
5. If Google's free quota is used up at that moment, the file is still saved and shows **"Indexing
   failed · Retry"**.

**What works now**

| Feature | Details |
|---|---|
| Chunking | ~500 characters, 75 overlap (1,000/150 on Day 8, changed on Day 9 after measuring), per page (for citations), split at paragraphs/sentences (Arabic `؟` too), headings kept with their text |
| Embeddings | Gemini `gemini-embedding-2`, 768 numbers, free tier; Ollama `bge-m3` possible (`EMBEDDING_PROVIDER`) |
| Storage | `chunks` collection: text, page, source, business, model, vector |
| Vector index | Atlas Vector Search `chunks_vector`: cosine, filter by business (tenant isolation inside the search); `npm run db:vector-index` |
| Automatic | Upload, FAQ add/edit → indexed; delete → chunks removed |
| Status | Searchable · N chunks / Not searchable yet / Indexing failed · Retry / search off |
| Catch-up | "Make searchable" button for older items (a few per request, safe on Vercel) |
| See it | Chunks tab in the document viewer (text, page, size, vector preview) |

**Proof:** `npm run test:day8` (37 checks, including a real vector search in English and Arabic, and a
search for another business returning nothing) + Days 4–7 still pass (24 + 16 + 41 + 44).

**Known limits (later days):** the agent doesn't search yet (Day 9: search API, Day 10: answers with
citations). On Vercel, search is off until `GEMINI_API_KEY` is added there (files and text are still
saved; "Make searchable" indexes them later). Changing the embedding model or size means re-indexing
everything (the dashboard shows those items as "Not searchable yet").

### F9: Semantic search over the knowledge base (Day 9, done)

**What it is:** the **retrieval** step of RAG. A customer's question, in Arabic or English, finds the
pieces of the business's documents and FAQs that **mean** the same thing, even with different words or a
different language. Each result says which **file and page** (or which FAQ) it came from, which is what
the agent needs on Day 10 to answer with a citation. Only the business's own knowledge is ever searched.

**The story (use case):**
1. Sara opens **Knowledge → Test search** and types "كم سعر تقويم الأسنان الشفاف؟" (How much are clear
   aligners?).
2. First result: **smile-care-clinic-guide.pdf, page 2**, "Clear aligners: from 15,000 SAR…", **Strong
   match** (0.863). Her Arabic question found the English price list.
3. She tries "Do you have Wi-Fi?". The PDF doesn't say, but the FAQ she added does: it comes first.
4. She tries "ما هي عاصمة اليابان؟" (capital of Japan). Every result is a **Weak match** and a yellow note
   says nothing matches well: the agent should say it doesn't know, or she can add an FAQ.

**What works now**

| Feature | Details |
|---|---|
| Search API | `POST /api/knowledge/search` `{ query, limit }` → top chunks with file name / FAQ, page, text, score, `relevant` |
| Languages | Arabic and English questions; finds text in either language |
| Tenant isolation | Business filter **inside** the vector search: another business's text can't appear or push results out |
| Quality | 10 of 10 test questions find the right chunk **first** (5 English, 5 Arabic, documents and FAQs) |
| Relevance | Score ≥ 0.8 = "Strong match"; clearly unrelated questions stay below (≤ 0.774) |
| Test search tab | Ask like a customer, see the 5 chunks the agent would read, score bars, example questions, Arabic and English |
| Better chunks | 500-character chunks (sharper matches); older documents show "Not searchable yet" until "Make searchable" |

**Proof:** `npm run test:day9` (32 checks: the 10 questions, unrelated questions, isolation both ways,
validation, roles, delete) + Days 4–8 still pass (24 + 41 + 44 + 37).

**Known limits (later days):** search finds candidates but can't know that an answer is *missing* when a
question sounds close ("price of a heart transplant" → the price list, 0.825). The agent (Day 10) reads
the chunks and refuses then. Each search uses one embedding call, so the free Gemini tier allows about
100 searches per minute. Off on Vercel until `GEMINI_API_KEY` is added there and the database is
connected (Day 12).

### F10: The support agent: answers from your documents, with sources (Day 10, done)

**What it is:** the AI agent customers talk to. It answers **only** from the business's own documents
and FAQs (RAG: Retrieval-Augmented Generation), puts a numbered **source** after each fact ([1], [2]),
and says **"Sorry, I don't have that information"** instead of guessing when the answer isn't there. The
reply **streams** in word by word. In the dashboard it lives on the new **Agents** page; on Day 11 the same
agent goes into the website widget.

**The story (use case):**
1. Sara opens **Agents** and types "How much does a dental implant cost, and how long does it take?".
2. About 2 seconds later the answer starts appearing: "A dental implant with a crown costs 5,500 SAR per
   tooth [1]. The full treatment takes 3 to 6 months [1]." Under it: **1 · smile-care-clinic-guide.pdf ·
   page 2**. She clicks the [1] and sees the exact lines from page 2.
3. She asks "How much is an implant?", then "And how long does it take?": the agent knows "it" is the
   implant.
4. She asks "What is the price of a heart transplant?". The agent answers "Sorry, I don't have that
   information. Please contact our team…", and a yellow note tells Sara to add an FAQ if customers ask it.
5. She switches the dashboard to Arabic and asks "من الطبيب الذي يعالج العصب؟" (everyday Arabic for "who
   does root canals?"): "الدكتور خالد المطيري [1]", from the English page 1.
6. A customer who just writes "السلام عليكم" gets "وعليكم السلام… كيف يمكنني مساعدتك؟", not "I don't know".

**What works now**

| Feature | Details |
|---|---|
| Agent API | `POST /api/agent/chat` `{ messages }` → a **Server-Sent Events** stream: `sources` → `delta`… → `done` (answered, citations, tokens, time) |
| Grounded answers | System prompt with numbered `<source>` chunks; rules: only these facts, cite [n], exact "I don't know" sentence, reply in the customer's language, short |
| "I don't know", 2 layers | Nothing even loosely related (score < 0.75) → fixed sentence **without calling the model** (0 tokens). Looks related but isn't (heart transplant, "do you sell cars?") → the model reads and refuses |
| Citations | [1] buttons in the reply open the exact chunk; chips show file + page or FAQ |
| Conversation | Follow-ups work ("and how long does it take?"): short follow-ups are also searched together with the previous question |
| Arabic & English | Replies in the customer's language; Arabic questions answered from English pages; greetings answered politely |
| Safety | A hidden "ignore your rules" inside a document is ignored; the system prompt isn't revealed; clients can't send "system" messages |
| Streaming details | Errors before the first word are normal HTTP errors (401, 400, 503 busy); after, an `error` event. Closing the chat stops the model (saves tokens) |
| Agents page | Chat with typing dots, streaming cursor, Stop and New chat buttons, example questions, "how it answers" panel, Arabic RTL |

**Proof:** `npm run test:day10` (43 checks: 8 answerable questions in English and Arabic must contain the
fact **and** cite a source that has it, 6 must be refused, greetings, follow-up, prompt injection,
isolation both ways, stream format, validation, login/origin, closing mid-answer) + Days 4–9 still pass.

**Known limits (later days):** the first words take about 2 seconds (search + model). The agent knows
only the documents and FAQs, not the live opening hours from Settings yet. Conversations aren't saved
(the inbox comes later). Off on Vercel until `GEMINI_API_KEY` is added there and the database is
connected (Day 12). The free Gemini tier limits how many answers per minute.


### F11: The website chat widget (Day 11, done)

**What it is:** the support agent from F10, on the business's **own website**, added with one line of
HTML. A chat bubble in the business's colour; visitors ask in Arabic or English and see the answer
stream in, with sources.

**The story (use case):**
1. Sara opens **Widget** in the dashboard, picks her clinic's purple, writes a welcome message, and copies
   the line `<script src="https://…/widget.js" data-key="wk_…" defer></script>`.
2. Her web designer pastes it into the clinic's website. A purple bubble appears bottom-right.
3. A visitor asks "How much is a dental implant?" and the answer streams in with "From: 1 · FAQ".
4. An Arabic visitor (site in Arabic, or the العربية button) gets everything right-to-left, the bubble on
   the left, and answers in Arabic.
5. Someone copies the line onto another site. Sara adds `clinic.sa` to **Allowed websites**; the copy
   stops working (403), her site keeps working.
6. If the key leaks badly, the owner presses **Make a new key**: the old line stops at once.

**What works now**

| Feature | Details |
|---|---|
| One script tag | `widget.js` (12 KB gzipped, IIFE, Preact), served by the dashboard; only `data-key` needed (`data-api`, `data-lang` optional) |
| Public API | `GET /api/widget/:key` (branding, cached 60 s), `POST /api/widget/:key/chat` (SSE stream, same agent as F10) |
| CORS | Widget routes allow any origin, no cookies; the dashboard API stays restricted |
| Allowed websites | Up to 10 origins; others get 403 `origin_not_allowed`; empty = any; dashboard always allowed |
| Branding | Business name + logo (from Settings), colour, welcome message per language, live preview in the dashboard |
| Arabic & English | Language from `data-lang` / the page's `lang` / business default, toggle in the header, full RTL |
| Safe on any site | Shadow DOM (no CSS clashes), sessionStorage chat per tab, friendly messages when AI is busy/off |
| Widget page | Embed code + copy, test page links (EN/AR), colour, greetings, allowed websites, key + new key (owner), reviewers read-only, skeletons |
| Test page | `/widget-test.html?key=…` (add `&lang=ar`): a plain HTML page with the widget |

**Proof:** `npm run test:day11` (30 checks: keys, public config, CORS headers + preflight, allowed
websites, bad keys, streamed answer + source, isolation between businesses, validation, roles, new key)
+ Days 4–10 still pass + the browser check on the plain HTML page and on a second origin.

**Known limits (later days):** no per-visitor rate limit yet (Days 23/26). (Conversations are saved since
Day 12, and the live API has its database and Gemini key since the Day 12 deploy.)


### F12: Saved conversations + the Inbox, Phase 1 deploy (Day 12, done)

**What it is:** every chat visitors have with the agent on the business's website is **saved**, and the
team reads them on a new **Inbox** page: what customers ask, what the agent answered (with its sources),
and which questions it couldn't answer. Plus the first real deploy: the live API now has its database
and Gemini, so the widget works on real websites.

**The story (use case):**
1. A visitor on Sara's clinic website asks "How much is a dental implant?" and then "Do you work on Friday?".
2. Sara opens **Inbox**. At the top: **● Visitor 7F3A · 2 min ago · 4 messages**, from `alnoor.sa`.
3. She opens it and reads both questions and answers. The first answer shows "1 · FAQ" (where it came
   from). The second has a gold note: the agent didn't find it, so it didn't guess.
4. She clicks **Not answered** to see every chat with such questions, then **Add an FAQ** for "Friday".
   Next time the agent knows.
5. The dot disappears once she has opened the chat. A new message from that visitor makes it unread again.

**What works now**

| Feature | Details |
|---|---|
| Saving | Widget sends a random `cv_…` id per browser tab; the API saves the question **before** answering and the reply **after** (text, answered or not, cited sources, error code) |
| Storage | `conversations` collection, messages embedded (max 200 per conversation), unique index (business, cv id), index (business, updatedAt) |
| Inbox API | `GET /api/conversations?filter=all\|unread\|unanswered&cursor=…&limit=…`, `GET /api/conversations/:id`, `POST /api/conversations/:id/read`; any role; cursor pages |
| Inbox page | List (visitor code, time ago, last message, message count, language, "not answered" badge, unread dot), filters with unread count, conversation view with sources and notes, "Load more", refresh every 15 s, skeletons, mobile (list ↔ chat), Arabic + English |
| Privacy | No personal data asked; the visitor's `cv_` id never reaches the dashboard; shown as "Visitor 7F3A" |
| Isolation | Every query filters by the logged-in business; the same `cv_` id on another business's widget is a separate conversation |
| Not saved | The dashboard's own test chat (Agents page), and requests without a conversation id |
| Phase 1 deploy | Live API on Vercel with MongoDB Atlas (0.0.0.0/0), Gemini chat + embeddings, Cloudinary, `APP_ORIGIN` = the dashboard |

**Proof:** `npm run test:day12` (34 checks: saving, same/new conversation, unanswered count, sources,
filters, read/unread, cursor pages, isolation, roles, 401, no id = not saved, bad id = 400) + Days 10–11
still pass. Live: `https://wakeel-api-three.vercel.app/api/health` shows `gemini` and `db: connected`.

**Known limits (later days):** staff can't reply from the Inbox yet (handover, Day 18). New chats show up
by refreshing every 15 s, not by a live push. A conversation continues only within one browser tab.

### F13: Tool calling + the tool registry (Day 13, done)

**What it is:** the agent can now **do things**, not only read documents. It has **tools**: small
functions on our server that the AI model may ask us to run. The first one, `getBusinessHours`, reads the
opening hours the owner set on the Settings page. Asking "Are you open on Friday?" makes the model call
it and answer from the real hours, Ramadan and holidays included.

**The story (use case):**
1. Sara's clinic is closed on Fridays (Settings → working hours). Nothing about hours is in her FAQs.
2. A visitor asks "Are you open on Friday?". The agent doesn't search the PDF for it: it calls
   `getBusinessHours`, sees Friday 2026-12-18 is closed, and replies "No, we are closed on Friday,
   December 18".
3. "What time do you close on Monday?" → "We close at 5 PM." In Arabic too: "نحن مغلقون يوم الجمعة".
4. "Is there parking?" still comes from her FAQ with its `[1]`: no tool needed.
5. In the Inbox and in the test chat, the reply shows a blue chip **"Checked your opening hours"**, so Sara
   knows the answer came from her settings.
6. She sets a special period ("Inventory day", closed) on the Settings page: the agent knows at once.

**How tool calling works**
```
customer: "Are you open on Friday?"
  → model (step 1): not an answer, a request: call getBusinessHours { "from": "2026-12-15", "days": 5 }
  → server: checks that input with zod, runs the tool for THIS business, sends the result back
  → model (step 2): reads the result → "No, we are closed on Friday, December 18."
```
The model never runs code and never sees the database. It can only ask, and only with input we check.

**What works now**

| Feature | Details |
|---|---|
| Tool registry | `apps/api/src/tools/`: each tool = name, description (tells the model when to use it), zod input, `run(ctx, input)`. `TOOLS` lists them; adding a tool = one file + one line |
| `getBusinessHours` | Input `{ from?: YYYY-MM-DD, days?: 1–14 }`. Returns today (date, weekday, time, open now?) and each day's shifts, with special periods applied (`hoursOn`, `isOpenAt` from Day 6). Refuses dates more than a year ahead |
| Safety | Input checked by zod (a weekday name, a fake date, 0 or 15 days are rejected); the business comes from the server (`ToolContext`), never from the model; unknown keys like `businessId` are dropped |
| Agent | Knows today's date and time in Saudi Arabia; rule: for hours, ALWAYS use the tool (it wins over a document). Up to 3 model steps per answer |
| Stream | New `tool` event `{ name, ok }` (no data); `done.tools` lists the tools used. The widget ignores it (Day 12 made unknown events safe) |
| Inbox + test chat | "Checked your opening hours" chip under replies that used a tool; saved with the message (`tools`) |
| Providers | Gemini and Groq through the AI SDK; `echo` has no tools |

**Proof:** `npm run test:day13` (25 checks: the registry, input checks, Saudi time, open now, Friday
closed, special period, one year limit, business B gets B's hours; the real agent calls the tool for
Friday/Monday/Arabic, not for an FAQ or an unrelated question; the Inbox records the tool) + Days 10–12
still pass.

**Known limits (later days):** (Since Day 14 the owner can switch tools on or off, see F14.) Since
the agent has tools, it no longer skips the model when nothing in the documents matches (a small cost in
tokens). (Booking tools arrived on Day 15, see F15.)

### F14: The Agent Builder: name, avatar, tone, language, instructions, tools (Day 14, done)

**What it is:** each business shapes **its own** AI agent on the **Agents** page: what it is called, the
picture customers see, how it talks, which language it replies in, extra instructions in the owner's own
words, and which tools it may use. The next reply follows the new settings, in the test chat and on the
website, with no waiting.

**The story (use case):**
1. Sara opens **Agents**. On the left: the Agent Builder; on the right: the test chat.
2. She names the agent **"Noura"**, picks the **first letter** avatar and the **Formal** tone. An "Unsaved
   changes" note appears; she clicks **Save agent**.
3. In the test chat she asks "What is your name?": "I am Noura, the assistant of Al Noor Dental. How may I
   assist you today?". On her website, the chat header now shows **N · Noura**.
4. Most of her patients write in English but she wants Arabic replies: she sets **Always Arabic**. "Is there
   parking?" → "نعم، يتوفر موقف مجاني للسيارات في طابق القبو بالمبنى [1]."
5. She writes an instruction: "End every answer with: Book online at alnoor.sa". The replies now end with it.
6. Her clinic's hours are changing and not set yet, so she switches **Opening hours** off: the agent stops
   checking them and says it doesn't have that information.
7. Her reviewer colleague sees all of it, read-only.

**What works now**

| Feature | Details |
|---|---|
| Identity | Name (1–40 characters) and avatar: business logo, first letter, robot, headset, sparkle, smile |
| Tone | Friendly (warm, simple), Professional (clear, to the point), Formal (courteous, formal Arabic) |
| Reply language | Same as the customer (default), always Arabic, always English; "I don't know" follows it |
| Instructions | Up to 1,000 characters, added to the prompt after the safety rules; they can't override them |
| Tools | On/off per tool (today: opening hours). A switched-off tool isn't offered to the model at all |
| API | `GET /api/agent/settings` (any role), `PUT /api/agent/settings` (owner, manager); same zod schema as the page |
| Storage | `agents` collection, one per business (unique), defaults when never saved |
| Widget | Header shows the agent's avatar + name, business name under it; the Widget page preview too |
| Page | Builder + test chat side by side, "Unsaved changes" note, read-only for reviewers, skeletons, Arabic RTL |

**Proof:** `npm run test:day14` (27 checks: defaults, 8 validation errors, save/reload, roles, 401,
isolation, widget config, tool filter; and the real agent: its name, renamed at once, always Arabic, an
instruction followed, an instruction that tries to break the rules ignored, hours tool on/off) + Days 10–13
still pass.

**Known limits (later days):** one agent per business (several agents, e.g. per channel, could come
later). The test chat uses the saved settings, not unsaved changes. Tone is a style hint: the model follows
it, but exact wording varies between replies.

### F15: Bookings: the agent books appointments from the chat (Day 15, done)

**What it is:** customers book (and cancel) appointments by chatting with the agent, on the website or in
the test chat. The agent only offers **free** times inside the **opening hours**, and the team sees every
booking on the new **Bookings** page.

**The story (use case):**
1. Sara opens **Bookings → Services** and adds "Teeth cleaning, 30 min, 150 SAR" and "Implant consultation,
   1 h, no fixed price".
2. At 11 PM a patient writes on the clinic's website: "Can I book a cleaning on Saturday at 5 PM?". The agent
   checks the calendar: "Yes, 5 PM is free. May I have your full name and mobile number?"
3. The patient answers "Sara Ahmed, 0551234567, yes please". The agent books it and replies with the code
   **BK-GRCF7F**.
4. Next morning the booking is on the **Bookings** page: 5:00 pm, Teeth cleaning, Sara Ahmed, +966551234567,
   "Booked by AI · website".
5. Someone else who saw the code writes "cancel BK-GRCF7F, my number is 0500000000": the agent can't find a
   booking with that code and number. The patient themself cancels with the code and their own number: done,
   and 5 PM is free again.
6. A patient calls the clinic to cancel: Sara presses **Cancel booking** ("Cancelled by your team").

**What works now**

| Feature | Details |
|---|---|
| Services | Name, length (30 min–4 h, 30-min steps), price in SAR (optional, stored as halalas), description, bookable on/off; up to 50 |
| Free times | From the opening hours of that date (Ramadan, Eid, holidays included) minus booked times; at least 1 hour ahead, up to 60 days |
| Booking in chat | Agent finds the service, checks free times, asks name + mobile, repeats the details, books after a clear yes (since Day 16 one complete message is enough, see F16), gives a code `BK-XXXXXX` |
| Cancel in chat | Needs the code + the same mobile; any mistake gets the same "no booking matches" answer |
| No double booking | 30-minute slots with a unique index: one booking per time, even with simultaneous requests |
| Limits | 3 upcoming bookings per mobile number; bookings start before midnight |
| Bookings page | Upcoming / past / cancelled, by day; time, service, name, phone, code, channel; staff cancel (owner, manager); refreshes every minute |
| Agent switches | Free times, book, cancel can each be switched off on the Agents page; without an active service they are off anyway |
| Inbox | Replies show "Checked free times", "Booked an appointment", "Cancelled a booking" |

**Proof:** `npm run test:day15` (46 checks; the real agent books, refuses a closed time, refuses a stranger's
cancel, cancels for the customer, answers in Arabic) + Days 10–14 still pass.

**Known limits (later days):** one calendar per business (no staff/rooms yet); no rescheduling in one step
(cancel + book); no SMS/WhatsApp confirmation (Day 19+); staff can't add a booking by hand yet. (Every
tool step is logged since Day 16, see F16.)

### F16: Multi-step agent loop + Action Log (Day 16, done)

**What it is:** the agent can take **several steps in one answer** (check the calendar, then book), and every
step it takes is saved in an **Action Log**, so the owner can always see what the agent really did.

**The story (use case):**
1. A patient in a hurry writes one message: "Please book a teeth cleaning on Thursday at 5 PM. I'm Sara Ahmed,
   0551234567."
2. The agent checks that 5 PM is free, books it, and replies with the booking code. One message, no back and forth.
3. If 5 PM is taken, the agent does **not** pick another time by itself: it offers the free ones.
4. The log shows both steps: `checkAvailability` (step 1), then `createBooking` (step 2), with what was asked,
   what came back and how long it took. The patient's number appears as `•••4567`.

**What works now**

| Feature | Details |
|---|---|
| Agent loop | Up to 5 model turns per answer; the last turn may only write text, so the customer always gets a reply |
| One-message booking | Only when the message has the service, date, time, full name and mobile; otherwise the agent asks, as on Day 15 |
| No made-up details | The server books only if the mobile number is in the customer's own messages, and the name too; otherwise the agent has to ask |
| Action Log | One entry per tool call: answer (run), step, tool, input, result or error, time taken, channel, date |
| Privacy | Phone numbers are masked before saving (last 4 digits kept) |
| API | `GET /api/actions` (any role, newest first, cursor pages); read-only |
| Storage | `actionLogs` collection, index (business, createdAt) |

**Proof:** `npm run test:day16` (28 checks: the loop with a fake model, made-up details refused, masking, the
API, and the real agent booking from one message with both steps in the log).

**Known limits (later days):** no dashboard page for the log yet (Day 20). If the customer closes the chat
while a tool is running, that call may be missing from the log (the booking itself is still saved). Old
entries are never deleted automatically. Customer names are kept in the log (more masking on Day 26). An
Arabic name that the agent writes in English letters can't be compared with the chat, so only the mobile
number is checked then.

### F17: VAT invoices and leads (Day 17, done)

**What it is:** the agent can **issue a Saudi VAT invoice** (a PDF in Arabic and English) for a booking, and
**save a lead** when a customer wants the team to contact them. The owner sees both on a new
**Invoices & leads** page.

**The story (use case):**
1. Sara booked a teeth cleaning (150 SAR). Later she writes: "Can you send me the invoice? My code is BK-2XAJXH,
   my mobile is 0551234567."
2. The agent checks the code and the mobile, and replies: "Your invoice INV-000001 is ready: 172.50 SAR with VAT."
   Under it is a button **📄 Open the invoice (PDF)**.
3. The PDF shows the clinic's VAT number, 150.00 + 22.50 VAT (15%) = 172.50 SAR, and the QR code that a
   Saudi tax app can read.
4. Khalid writes: "Can your team call me about implants? I'm Khalid Ali, 0559876543." The agent saves a lead.
   The owner sees it under **Leads**, calls him, and presses **Contacted**.

**What works now**

| Feature | Details |
|---|---|
| VAT maths | Integer halalas; VAT = 15% on top of the price, rounded to the nearest halala (150.00 → 22.50 → 172.50). Shared code, so the server and the dashboard print the same numbers |
| VAT number | Settings → Business: optional, 15 digits starting and ending with 3 (spaces and dashes are removed). Without it the invoice tool is **not offered** to the agent |
| Invoice tool | `createInvoice(code, mobile)`: the booking code AND its mobile (the mobile must be in the customer's own messages); one invoice per booking (asking again gives the same one); refused for a cancelled booking or a service without a fixed price |
| Invoice numbers | INV-000001, INV-000002, … per business, never repeated, also when several are issued at the same moment |
| The PDF | A4, Arabic and English, made on request from the saved invoice (the amounts never change later); IBM Plex Sans Arabic font; the ZATCA phase-1 QR code (seller, VAT number, time, total, VAT); only the last 4 digits of the mobile |
| The customer's link | `/api/i/<secret>`: opens the PDF without a login; a long random secret, not the invoice number; not cached, not indexed |
| Lead tool | `saveLead(name, mobile, need)`: name and mobile must be in the customer's own messages; the same mobile again updates the open lead instead of making a second one |
| Dashboard | **Invoices & leads** page: invoices (number, customer, service, amounts, Open PDF) and leads (name, mobile, need, New/Contacted). Banner when no VAT number is set |
| Links in chats | In the widget, the test chat and the Inbox, an invoice link of **our own address** becomes a button; any other link stays plain text |
| API | `GET /api/invoices`, `GET /api/invoices/:id/pdf` (any role), `GET /api/leads`, `PATCH /api/leads/:id` (owner/manager), public `GET /api/i/:token` |
| Storage | `invoices` (unique: business + number, business + booking, token) and `leads` (business + date; business + mobile + status) |

**Proof:** `npm run test:day17` (46 checks: the VAT maths, the VAT number, the tool's checks, numbers at the
same moment, the PDF's text and QR, links and logins, leads, and the real agent issuing an invoice and saving
leads in English and Arabic).

**Known limits (later days):** this is a **simplified tax invoice** (phase 1). ZATCA phase 2 (Fatoorah: signed
XML sent to the tax authority) is not done. One line per invoice (one booking). A very long service name is
cut with "…" in the PDF. Prices are always "VAT on top"; a "price includes VAT" switch can come later. The
fonts are bundled for Vercel (`includeFiles`), but the live PDF is checked only at the next deploy. Leads have
two statuses only (New, Contacted); no notes or reminders yet.

### F18: Handover to a human (Day 18, done)

**What it is:** when a customer is angry, asks for a real person, or the agent can't answer twice in a row,
the chat moves to **Needs human**. The AI stops in that chat. Someone on the team takes over from the
Inbox, and their replies appear in the customer's chat on the website. "Give back to AI" lets the agent
answer again.

**The story (use case):**
1. A patient writes: "I want to talk to a real person. My appointment was cancelled without asking me!"
2. The agent replies "A member of our team will join this chat" and hands the chat over.
3. In the Inbox the chat shows **Needs human** (red, with a count), the reason ("The customer asked for a
   person") and the agent's one-line summary.
4. Huda (manager) presses **Take over** and writes: "I'm so sorry. Can I book you for tomorrow at 10 AM?"
5. A few seconds later the patient sees it in the website chat, under "Huda Manager · Team".
6. When it's sorted, Huda presses **Give back to AI**.

**What works now**

| Feature | Details |
|---|---|
| When a chat is handed over | The agent calls `handOverToHuman` (angry or complaining; asks for a person), or the server sees a **second "I don't know" in a row** (stuck) |
| The AI pauses | While the team has the chat, the customer's messages are saved and the AI answers nothing. While nobody has answered yet, the customer sees "A team member will reply here", with the business phone if set |
| Inbox | "Needs human" filter with a count, a status chip on each chat, the reason, the summary, **Take over**, **Give back to AI**, and a reply box |
| One person at a time | If Huda has the chat, someone else's Take over or reply gets "Huda is already handling this chat" (409) |
| Roles | Owners and managers can take over and reply; reviewers read only |
| Website widget | After a handover, it asks every 4 seconds for the team's replies (only while the tab is visible) and shows them with the staff member's name. It stops when the chat is given back |
| Switch | The handover is a tool on the Agents page; switched off, the agent never hands over (and the "stuck" rule is off too) |
| API | `POST /api/conversations/:id/takeover`, `/reply`, `/release` (owner, manager); public `GET /api/widget/:key/conversations/:cvId?after=…` |
| Storage | New fields on `conversations`: `status` (ai / needs_human / human), `handover` (reason, time, summary), `assignee`; messages can be `staff` with the author's name. Index (business, status, updatedAt) |

**Proof:** `npm run test:day18` (26 checks: the paused AI, the Inbox filter, take over and reply, "someone else
has it", roles and isolation, the widget's updates, the stuck rule, and the real agent handing over an angry
customer and an Arabic "I want a real employee", while a normal question stays with the AI).

**Known limits (later days):** no email or sound alert when a chat needs a person (only the Inbox count). If
nobody on the team answers, the customer waits (the phone number helps). The widget asks every 4 seconds
instead of being pushed (simple and works on Vercel; a push channel later). No "typing…" from staff. The
reply can't attach files. Analytics on handovers come on Day 25.

### F19: Approvals for risky actions (Day 19, done)

**What it is:** some things the agent must not do on its own. Today that is **cancelling a booking**. The
agent checks the code and the mobile, then files a **request** instead of cancelling. The request waits on the
new **Approvals** page until someone on the team presses **Approve** (the booking is cancelled) or **Reject**
(nothing changes). The customer gets the answer in their website chat.

**The story (use case):**
1. Sara writes: "I can't come tomorrow. Please cancel my booking BK-83H7MG, my mobile is 0559876543."
2. The agent: "Your cancellation request was sent to our team for approval. You will see their answer here."
3. The menu shows **Approvals 1** (red). The request shows the booking, Sara's name and a masked mobile (•••6543).
4. Ali (reviewer) presses **Approve**. The booking is cancelled and its time is free again.
5. Sara's chat shows "Your booking BK-83H7MG … is now cancelled", from "Ali Reviewer · Team".

**What works now**

| Feature | Details |
|---|---|
| Cancel waits for a person | Always (the business's choice, no switch). The tool returns `approvalRequested`; the agent is told never to say "cancelled" |
| Approvals page | Waiting (the longest waiting first) and Decided tabs, a red count in the menu, Approve and Reject |
| Who decides | Owners, managers **and reviewers** (the job the reviewer role was planned for) |
| One request per booking | Asking again, even 3 times at once, gives the same request (a unique index on waiting requests) |
| One decision per request | "Decide only if still waiting": two people at the same moment → one wins, the other gets "already decided" (409) |
| Approve but it can't run | If the booking was cancelled from the Bookings page meanwhile, or has started, the request becomes **failed** with the reason, and the customer is told |
| The customer is told | A message in their chat (English or Arabic), from the person who decided. The widget keeps asking every 4 s while a request waits |
| Safety fix | The cancel tool now refuses a mobile number the customer never typed (like bookings and invoices) |
| API | `GET /api/approvals?filter=pending\|done`, `POST /api/approvals/:id` `{ decision: "approve" \| "reject" }` |
| Storage | New collection `approvals` (the booking, name, masked mobile, status, who decided and when). The full mobile is not copied |

**Proof:** `npm run test:day19` (21 checks: the tool asks instead of cancelling, an invented mobile, one request
per booking, list and count, roles and isolation, Reject, Approve, two people at the same moment, the customer's
answer in English and Arabic, Approve after the booking was gone, and the real agent sending a request).

**Known limits (later days):** only cancelling uses it, because there are no refund or discount tools yet (they
can plug into the same queue). No email or sound alert: only the count in the menu. A request doesn't expire.
