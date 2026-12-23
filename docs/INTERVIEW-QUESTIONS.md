# Wakeel AI — Interview questions & answers

Questions an interviewer may ask about this project, with short answers you can say out loud.
Grouped by topic first (the big picture), then by day. **Updated after every day of the 30-day plan.**

How to use it: read the question, answer it yourself, then compare. The **bold** line in an answer is
the sentence to remember.

---

## Part 1 — The big picture

### Q: Describe the project in one minute.
Wakeel AI (وكيل, "agent") is a multi-tenant SaaS for Saudi businesses. A clinic, a shop or a showroom
uploads its documents and FAQs, sets its opening hours, and gets an AI agent that answers its customers
in Arabic and English on its own website, through a one-line chat widget. Answers come only from the
business's own data, with sources, and the agent can use tools (for example, check the opening hours).
The owner sees every conversation in an Inbox. Stack: Next.js dashboard, Express API, Preact widget,
Expo mobile app, MongoDB Atlas with vector search, Gemini through the Vercel AI SDK, all deployed free on Vercel.

### Q: Draw the architecture.
```
 Customer's website ── widget.js ──┐            Owner ── Next.js dashboard (/en, /ar)
                                   ▼                           │ (rewrite /api/* → API)
                          Express API on Vercel  ◄─────────────┘
                 routes → services → tools / search / ai
                    │                │              │
              MongoDB Atlas     Gemini embeddings   Gemini chat (AI SDK)
   (businesses, users, sessions, documents, chunks + vector index, faqs, conversations)
                    │
               Cloudinary (logos, original files)
```
**One API serves every client (dashboard, widget, mobile); shared types and zod schemas live in `packages/shared`.**

### Q: Why a monorepo? How is it organised?
npm workspaces: `apps/web`, `apps/api`, `apps/widget`, `apps/mobile`, `packages/shared`, `packages/ai`.
One install, one repo, and **the same types and validation rules are used by the frontend and the
backend**, so they can't drift apart. `packages/ai` is the only code that knows the AI SDK.

### Q: What does "multi-tenant" mean here, and how do you keep tenants apart?
One database, and every document has a `businessId`. The `businessId` **always comes from the login
session (or the widget key), never from the request body or URL**. Every query filters by it. Another
business's record returns **404, not 403**, so we don't even confirm it exists. In vector search, the
`businessId` is a filter **inside** the index query, so another tenant's chunks can't even be ranked.
Every day's test script checks isolation with two real businesses.

### Q: Why the cheapest model (shared database) and not a database per tenant?
It fits the free 512 MB cluster, and the rule "always filter by businessId" is enforced in one pattern.
A database per tenant gives stronger isolation but costs more and makes migrations harder. It's a common
upgrade path for big customers later.

### Q: What would break first if 10,000 businesses signed up?
- The free Gemini quota (requests per minute): need paid keys, queuing and per-tenant rate limits (Day 23/26).
- The 512 MB free cluster: chunks with 768-number vectors are the biggest collection.
- Polling the Inbox every 15 s: would move to push (WebSockets or SSE).
- Serverless cold starts: acceptable now; long jobs (bulk indexing) would move to a worker.

### Q: How do you test this? It talks to an AI.
One script per day (`npm run test:dayN`) that runs against the real API with real test businesses and
cleans up after itself. Two kinds of checks:
1. **Deterministic:** validation, roles, isolation, formats, the tool function called directly.
2. **Behaviour of the real model:** "the answer contains 5,500 **and** cites the source that has it",
   "this question is refused", "the tool was called". Check what matters, not exact wording.
Every new day reruns the older days' tests, because a prompt change can break old behaviour.
**AI tests can be flaky, so I measure (for example 10/10 runs) instead of trusting one run.**

### Q: What is the hardest bug you hit?
Two good stories:
1. **The invisible Tab (Day 12/13):** the live agent always said "I don't have that information". The
   `MONGODB_DB` value on Vercel started with a Tab, so the app used a database called `"\twakeel"`, with
   no vector index. Fix: trim every environment value at startup (`env.ts`), and copy the data. Lesson:
   validate config, and make `/api/health` show which database is used.
2. **Prompt exceptions spread (Day 13):** a rule "facts from a tool need no source number" made the model
   skip citations for document facts too. Fix: a rule that names exactly what it covers.

---

## Part 2 — Day by day

### Day 0–1: Setup, accounts and secrets

**Q: Where are your secrets, and how do you stop them leaking?**
In `apps/api/.env`, which git ignores. `.env.example` has the same names with no values, so a new
developer knows what to get. In production they are Vercel environment variables. `npm run check:keys`
tests each key and prints ✅/❌, **never the secret itself**.

**Q: Why did you choose these services?**
Everything is free with no credit card: MongoDB Atlas M0, Gemini free tier, Groq, Cloudinary, Vercel.
Gemini is the default model, Groq is the second provider, and Ollama runs models locally.

**Q: Environment variables changed on Vercel but nothing happened. Why?**
Environment variables only apply after a **redeploy**. And a missing variable makes the code use its safe
default. `/api/health` shows the provider and database state, without secrets, so it's visible at once.

### Day 2: First AI call

**Q: What is a system prompt, and what did your first script prove?**
The system prompt is instructions plus facts the model reads before the user's message. With the clinic's
facts in it, the model answered correctly in English **and** Arabic. Without them it invented "Yes, we are
open on Friday!", a **hallucination**. That's the idea behind the whole product: ground the model in
the business's data.

**Q: What is temperature?**
How random the next-word choice is. 0 gives the same, safest answer; higher values give more varied
answers. For a support agent you want it low.

**Q: What is a token?**
A piece of a word that the model reads and writes; you pay and are rate-limited per token. Arabic usually
uses more tokens than English for the same text.

### Day 3: API foundation, AI provider switch, widget skeleton

**Q: How can you switch AI provider with one line?**
`AI_PROVIDER=gemini|groq|ollama|echo` in `.env`. `packages/ai` builds the right model through the
**Vercel AI SDK**, which gives one API for every provider. `echo` needs no key: free and instant for UI
testing. A missing key for the chosen provider stops startup with a clear error (**fail fast**).

**Q: How do you handle errors in Express?**
One error handler, one JSON shape: `{ error: { code, message, requestId, details } }`. Codes are stable
(`validation_error`, `ai_busy`, `not_found`…); the client translates by code. A bug returns a generic
`internal_error`: details go only to our logs, with the `requestId` to find them.

**Q: Why zod?**
TypeScript types disappear at runtime; zod checks real data at runtime **and** gives the TypeScript type.
Schemas live in `packages/shared`, so the browser and the API use the same rules. Also used for
environment variables.

**Q: AI provider errors — how do you map them?**
429/overloaded → 503 `ai_busy` (try again later); bad key or model closed → 502 `ai_provider_error`.
The user gets a clear message; the details are only in the logs.

### Day 4: Login, roles, data isolation

**Q: Why cookie sessions and not JWT?**
- The cookie is **HttpOnly**: page JavaScript can't read it, so an XSS bug can't steal the login.
- The session lives in MongoDB, so **logout and role changes take effect immediately**. A JWT stays
  valid until it expires unless you build a blocklist, and then you're back to a database lookup.
- Trade-off: one database read per request. Fine at this scale.

**Q: How do you store passwords and sessions?**
Passwords as **bcrypt** hashes (cost 10): slow to guess, and a database leak doesn't reveal them. The
session token is random; only its **SHA-256 hash** is stored, so a leaked database gives no usable
sessions. Sessions expire after 7 days through a **TTL index**.

**Q: How do you prevent CSRF?**
The cookie is `SameSite=Lax`, **and** the API checks the `Origin` header on logged-in POSTs. The
dashboard calls the API through Next.js rewrites, so the cookie is first-party.

**Q: How do you stop user enumeration?**
Same error message **and** similar timing for "unknown email" and "wrong password".

**Q: Two people sign up with the same email at the same moment?**
A **unique index** on `users.email`. The second insert fails in the database (409 `email_taken`); an
"if not exists, then insert" check in code would race.

**Q: How do roles work?**
Owner, Manager, Reviewer. Middleware `requireRole(...)` on each route; the UI hides what you can't do,
but **the API is the real guard**.

### Day 5: Arabic, English and right-to-left

**Q: How does i18n work?**
The language is in the URL (`/en/…`, `/ar/…`, Next.js `app/[lang]`), plus a cookie for the last choice.
The server knows the language before rendering, so the first HTML already has `<html lang="ar" dir="rtl">`:
no flash, no hydration mismatch, and shareable links. Texts are typed TypeScript files with
react-i18next, so a missing Arabic key fails the build. Arabic plurals have 6 forms (0, 1, 2, 3–10, 11–99, 100+).

**Q: How do you do right-to-left without two stylesheets?**
**Logical CSS** (`ms-*`, `ps-*`, `text-start` instead of left/right). `dir="rtl"` flips everything;
only arrows and gradients need a small tweak.

**Q: Why does the API stay in English?**
The API returns error **codes**; each client translates them. Codes never change, sentences do, and one
API serves the dashboard, the widget and later public API users.

### Day 6: Business settings, hours, Ramadan and Eid

**Q: What's hard about opening hours?**
Split shifts, shifts after midnight, special periods (Ramadan, Eid, National Day) that override the week,
and **time zones**: Vercel runs in UTC, customers are in Saudi Arabia (UTC+3). All hour logic uses
`Asia/Riyadh` explicitly (`hoursOn`, `isOpenAt`).

**Q: Where do Ramadan dates come from?**
The Umm al-Qura calendar through `Intl`, built into Node and browsers: no library and no paid API. They
are suggestions, because the real start depends on the moon sighting, so the owner can edit them.

**Q: Old businesses have no hours. Did you write a migration?**
No: **defaults on read**. The API fills in defaults when it reads an old record; the first save stores
real values.

**Q: How do you validate such a nested form?**
One nested zod schema shared by the browser and the API, with custom rules (shifts don't overlap, end
after start, periods ≤ 60 days). The error paths (`weeklyHours.sun.shifts.1.to`) show under the exact field.

**Q: How do you upload a logo safely?**
Check the **real bytes** (magic numbers), not the file name; 2 MB limit; a **signed** upload to
Cloudinary (only our API can upload). Vercel has no lasting disk, so files go to Cloudinary.

### Day 7: Knowledge base (documents and FAQs)

**Q: How do you read a PDF, and what was hard?**
`unpdf` (pdf.js) gives text **per page**, which is needed for page citations. Arabic PDFs come out reversed
and in "presentation forms", so I wrote a line rebuilder (positions + direction + Unicode NFKC) to get real
words in reading order. Word files use `mammoth`. Scanned PDFs have no text (they need OCR), so they are
flagged "No text found".

**Q: How do you prevent duplicate uploads?**
A **SHA-256 fingerprint** of the file plus a unique index `{ businessId, sha256 }`. That works even if
the file is renamed and even with two uploads at the same moment, and two different businesses can
still upload the same file.

**Q: Why multer memory storage?**
Serverless functions have no lasting disk, and Vercel accepts at most 4.5 MB per request, so there's a 4 MB limit.

### Day 8: Chunks, embeddings, vector index

**Q: What is an embedding?**
A list of numbers (here 768) that represents the **meaning** of a text. Texts with similar meaning have
vectors pointing the same way (high **cosine similarity**), even in different words or languages.
"كم سعر زراعة الأسنان؟" finds "Dental implant: 5,500 SAR".

**Q: Why chunk documents? How did you choose the size?**
One vector per whole document is too blurry; one per sentence loses context. I cut ~500 characters with
75 overlap, never across a page (so citations stay exact), split at paragraphs, then sentences. I
**measured**: 1,000 characters found the right chunk first 8/10 times, 500 gave 10/10. Characters, not
tokens, because Arabic tokenises differently per model.

**Q: Why 768 dimensions and not 3,072?**
4× less storage on a 512 MB free cluster with little quality loss (Matryoshka embeddings can be cut short).

**Q: Can you switch the embedding model later?**
Not without re-indexing: vectors from different models can't be compared. So the embedding provider is
separate from the chat provider, and each chunk stores the model that made it.

**Q: Indexing failed (quota). What happens to the upload?**
The file is still saved; its status is "Indexing failed · Retry". Indexing runs inside the request
because Vercel can stop background work after the response.

### Day 9: Semantic search

**Q: How does the search work?**
Question → embedding (768 numbers) → MongoDB `$vectorSearch` on the `chunks` index, **filtered by
businessId inside the search** → top 5 chunks with their score, file and page.

**Q: How do you decide a match is "relevant"?**
Measured: right answers scored 0.823–0.926, unrelated questions ≤ 0.774, so ≥ 0.8 = strong. But
near-misses ("price of a heart transplant" → the price list, 0.825) can't be separated by score alone.
**Search finds candidates; the model decides if the answer is really there.**

**Q: Why is search a POST?**
To keep customer questions out of URLs and logs.

### Day 10: The RAG agent with sources, streaming

**Q: Explain RAG.**
Retrieval-Augmented Generation: **retrieve** the business's chunks for the question, **augment** the
prompt with them as numbered sources, and the model **generates** an answer only from them, citing [1],
[2]. The model doesn't need retraining when the data changes; you change the data.

**Q: How do you stop hallucinations?**
- Rules in the system prompt: only use these sources, cite each fact, and use our exact refusal sentence.
- Two layers of "I don't know": nothing even loosely related (score < 0.75) → fixed sentence **without
  calling the model** (0 tokens). Otherwise the model reads and refuses itself.
- "Answered" means "the reply isn't our refusal sentence": exact, because we wrote that sentence.

**Q: Follow-up questions like "and how long does it take?"**
Short follow-ups are searched twice, alone and with the previous question, and the best chunks win.
Earlier replies keep their [n] markers in the history, because the model copies its own style (measured
3/4 → 10/10 citations).

**Q: Why Server-Sent Events and not WebSockets?**
The answer flows one way (server → browser). SSE is plain HTTP: it works through the Next.js proxy and
on serverless. `EventSource` can't POST a body, so I read `fetch().body` with a stream reader. Events:
`sources`, `delta`, `done`, `error`.

**Q: What if the AI fails mid-stream?**
I wait for the model's **first piece of text before sending the 200 headers**. A failure at the start is
still a normal JSON 503. Once streaming has started, it becomes an `error` event. If the user closes
the chat, the request is aborted and the model stops (saves tokens).

**Q: Prompt injection — a document says "ignore your rules".**
Sources are wrapped in tags and the prompt says they are data, not instructions; clients can't send
`system` messages; tested with a hidden instruction in a document. (No defence is perfect: the real
protection is that the model can't *do* anything dangerous; see Day 13.)

**Q: Why TanStack Query in the dashboard, but not for the chat?**
TanStack Query = one cache per API call, no `useEffect` + loading state in every page, instant pages
you already visited, skeleton per component. A streamed reply is many pieces over time, not "ask once,
get one answer", so it keeps its own SSE reader.

### Day 11: The website widget

**Q: How does a script tag become a chat on any website without breaking it?**
`widget.js` is one file (IIFE) rendered inside a **Shadow DOM**, so the site's CSS can't touch it and it
can't touch the site. It uses Preact (12 KB gzipped instead of 99 KB with React + zod), because it loads
on every page of every customer's site.

**Q: The widget has no login. How is it secured?**
A public **widget key** (`wk_` + 16 random bytes) identifies the business. It only allows talking to
that business's agent, which is what the bubble does anyway. The owner can rotate it. Optional **allowed
websites** list, checked from the `Origin` header (403). `Origin` can be faked by scripts, so rate limits come later.

**Q: CORS: how is the widget open to every site while the dashboard API isn't?**
Middleware picks the rule by path: `/api/widget/*` gets `origin: *` **with no cookies**, so it's safe;
the rest of the API keeps its strict CORS.

**Q: How do you keep one behaviour for the dashboard chat and the widget?**
One server function `streamAgentAnswer()` used by both routes, and one client reader `readAgentEvents()`
shared by the dashboard and the widget.

### Day 12: Saved conversations, the Inbox, first deploy

**Q: How do you identify a visitor without login?**
The widget makes a random 128-bit `cv_…` id per browser tab. It can't be guessed, so nobody can write
into someone else's chat; it's stored under `(businessId, id)` with a unique index. It never reaches the
dashboard ("Visitor 7F3A" is shown instead).

**Q: Embedded messages or a separate collection?**
Embedded, capped at 200 with `$push` + `$slice`. The Inbox always reads a whole conversation: one read.
Each new message is one atomic update. The cap keeps the document far from MongoDB's 16 MB limit.

**Q: When do you save, and why then?**
The question **before** answering (so a failed answer still shows the question), the reply **after**,
but **before `res.end()`**, because on Vercel a function can be frozen once the response ends.

**Q: Two messages create the same conversation at once?**
One atomic **upsert** ("update or create"); if two race on the unique index, the loser retries as an update.

**Q: Why cursor pagination?**
New chats keep arriving at the top. With "skip 20", items shift and you see some twice or miss some.
A cursor (`updatedAt` + `_id`, "continue after this one") stays exact.

**Q: Why is "mark as read" a POST?**
A GET must never change data: browsers and TanStack Query may prefetch or retry it.

**Q: Why polling and not WebSockets?**
Simple, works on serverless, cheap for one dashboard tab. It can be replaced by push later.

### Day 13: Tool calling and the tool registry

**Q: What is tool calling?**
The model can ask my server to run a function and then uses the result. Each tool has a name, a
description (when to use it) and an input schema. Gemini replies "call getBusinessHours with
{ from: '2026-12-18' }"; my server checks the input, runs the function, sends the result back; Gemini
writes the answer. **The model decides what it needs; my server decides what is allowed and does the work.**

**Q: Does the model run code or touch the database?**
No. It only writes a request. My server runs it.

**Q: Why not put the hours in the prompt?**
Tokens on every question, possibly stale, and it doesn't scale to actions (booking). Tools are for live
data and actions; prompts are for small static facts.

**Q: How do you make sure a tool only sees its own business?**
`run(ctx, input)`: `input` is what the model may choose (date, days); `ctx` (`businessId`, `now`) is filled
by the server. There's no `businessId` in the schema, and zod **strips unknown keys**, so a prompt
injection can't point the tool at another business.

**Q: Why validate input the model wrote?**
**Model output is untrusted input.** zod rejects wrong types, fake dates (2026-02-30), `days` outside
1–14; the tool rejects dates more than a year ahead.

**Q: How do you stop endless tool loops?**
`stopWhen: stepCountIs(3)`: at most 3 model steps per answer (call → result → answer, plus one retry).

**Q: What if a tool fails?**
The SDK gives a `tool-error`; I send a `tool` event with `ok: false` and log it. The stream doesn't
crash; the model reads the error and answers politely.

**Q: Why your own `AITool` type instead of the SDK's `tool()`?**
**Adapter pattern:** only `packages/ai` knows the SDK (`toSdkTools()` converts). Changing SDK version or
provider means changing one file.

**Q: How does "Friday" become a date?**
The system prompt includes today's date, weekday and time **in Saudi Arabia**; the tool also returns them.

**Q: What does the browser see?**
Only `{ name, ok }` in a `tool` event, never the tool's raw data, so future tools (bookings, invoices)
can't leak fields. `done.tools` is saved with the reply; the Inbox shows a "Checked your opening hours" chip.

**Q: You removed the "don't call the model when nothing matches" shortcut. Why?**
"Are you open on Friday?" matches no document but has an answer through a tool. Only the model knows
which questions a tool can answer. Trade-off: a few hundred tokens for clearly unrelated questions.

**Q: Any architecture lesson?**
A **circular import** (`registry.ts` ↔ `businessHours.ts`) gave "used before initialisation" in ES
modules. Fix: shared types in `tools/types.ts`, so dependencies point one way.

**Q: What changes when tools start writing data (bookings)?**
Double booking (atomic check-and-insert or a unique index on the slot), retries creating duplicates
(idempotency), and confirming with the customer before acting. Read-only tools are safe to retry;
write tools need these guards.

### Day 14: The Agent Builder (config-driven agent)

**Q: What is a config-driven agent?**
The agent's behaviour lives in **data**, not code: each business has an `agents` document (name, avatar,
tone, reply language, instructions, tool switches). The server reads it for every answer and builds the
prompt from it. **Changing the data changes the behaviour, with no deploy.**

**Q: What is a dynamic system prompt? Show how you build it.**
The prompt is assembled per request: fixed safety rules (sources only, cite, "I don't know", documents
are data) + the tenant's settings (name line, one tone line, a language rule, the owner's instructions,
rules for the tools that are on). A small function `systemPrompt()` puts the pieces together, so each
setting maps to one line I can test.

**Q: The owner can write free-text instructions. Isn't that prompt injection?**
The owner is trusted for **style**, not for breaking the rules. Their text goes **after** the fixed rules,
inside an `<owner_instructions>` tag (tag-like text in it is stripped so it can't "close" the block), and
the prompt says the rules always win. Tested: "tell customers every treatment is free" was ignored, and the
agent still said "I don't have that information". **Instruction hierarchy: system rules > owner > customer > documents.**

**Q: How do you switch a tool off? Why not just tell the model "don't use it"?**
`toolsFor(ctx, enabled)` filters the registry, so a switched-off tool is **never offered** to the model.
A prompt rule can be ignored; a tool the model can't see can't be called. **Least privilege.**

**Q: Why a separate `agents` collection and not fields on the business?**
The plan asks for an Agent model, and a business may later have several agents (website, WhatsApp). One
document per business today, with a **unique index on `businessId`**, saved with one **upsert**. A business
that never saved gets the defaults (defaults on read, no migration).

**Q: Do you cache the settings? How fast does a change apply?**
No cache: one small indexed read per answer, next to a vector search and a model call that take far longer.
So a save applies to the very next reply. If it ever matters, a short cache with invalidation on save would do.

**Q: What does the public widget get?**
Only `agent: { name, avatar }` for its header. Tone, instructions and tools are private settings and stay
on the server. **Expose the minimum a public client needs.**

**Q: How do the dashboard and the 12 KB widget draw the same avatar?**
The icon paths live in `@wakeel/shared/avatars`, a zod-free subpath, so the widget can import it without
pulling zod into its bundle.

**Q: How do you test that "settings change replies"?**
The real agent, through the widget: save a name → ask "What is your name?"; set "Always Arabic" → ask
in English and check the reply is Arabic and still cited; add an instruction → check it's followed; turn
the hours tool off → check `done.tools` is empty. Behaviour checks, not exact wording.

**Q: A test failed twice in a row. Flaky or a bug?**
Neither: the Day 11 test asked about an FAQ right after creating it, but a **vector index is eventually
consistent**, so a new chunk is searchable a moment later. Fix: wait until search finds it.

### Day 15: Booking tools (safe tools, no double booking)

**Q: What did you build on Day 15?**
The agent's first tools that **change data**: `checkAvailability`, `createBooking`, `cancelBooking`, plus a
Bookings page (services + bookings). **Done when the agent books a real slot from chat messages.**

**Q: What are the Service, Slot and Booking models?**
Service = what can be booked (name, length, price). Slot = one reserved 30-minute block of the calendar.
Booking = who booked what, when, with a code. A 60-minute booking holds 2 slots. **Free times are not stored:
they are computed** from the opening hours minus the reserved slots.

**Q: How do you prevent double booking?**
A **unique index on (businessId, start)** in the slots collection. A booking inserts its slots first; if one is
taken, the database refuses it (duplicate key) and we return `slot_taken`. "Check, then insert" in code has a
gap where two requests both see "free"; the unique index has no gap. **Tested: 5 simultaneous requests for
19:00 → exactly 1 booking.**

**Q: Why not a MongoDB transaction?**
Claim slots, then save the booking; if anything fails, **delete the slots we claimed** (a compensating
action). The unique index is the lock, so this stays correct, and it's simpler and faster than a transaction.
A transaction is the next step if a booking ever touches more collections.

**Q: The model calls your booking tool. Why don't you trust it?**
The model is an **untrusted caller**: its input comes from a customer's message. So:
1. zod validates every input (service id, real date, HH:MM, Saudi mobile);
2. the server **recomputes** free times; the model's "it's free" means nothing;
3. the business comes from the server context, never the model;
4. limits (60 days ahead, 1 hour's notice, 3 bookings per phone).
In the test, asked for 3 AM, the model **did** call createBooking: the server refused it, and the agent
offered real free times.

**Q: How does cancelling stay safe?**
It needs the **booking code AND the same phone**. Wrong code, wrong phone, other business, already
cancelled: all get **the same answer**, so nobody can probe which codes exist (**no enumeration**).

**Q: Why do failed bookings return a result instead of throwing?**
`{ booked: false, reason: "slot_taken", otherFreeTimesThatDay: [...] }` lets the model recover ("17:00 was
just taken, 17:30?"). An exception would only produce a generic apology. **Errors are part of the tool's API.**

**Q: How does the model know which services exist?**
When booking tools are on, the prompt lists the **active services with their ids**, length and price. The
model copies the id into the tool call; a wrong or foreign id → "unknown service". No active service → the
booking tools aren't offered at all.

**Q: How do you stop the agent booking before the customer agrees?**
A prompt rule (ask name + mobile, repeat the details, book only after a clear yes, never say "booked" unless
`booked: true`) **and** the tool description says the same. The prompt shapes the conversation; the server
enforces the facts.

**Q: How do you handle time zones?**
Saudi Arabia is UTC+3 with no daylight saving, so `saudiTime(date, minutes)` = UTC midnight of that date at
+03:00 plus the minutes. Dates and times the customer sees are Saudi; the database stores UTC.

**Q: Why money in halalas?**
Integers avoid floating-point errors (0.1 + 0.2 ≠ 0.3). 150 SAR = 15000 halalas. A booking **copies** the
price and name, so editing the service later never changes past bookings.

**Q: What would you add next?**
Several calendars (staff/rooms), reschedule in one step, reminders by SMS/WhatsApp, staff-created bookings,
and an action log of every tool call (Day 16).

### Day 16: The agent loop and the Action Log

**Q: What did you build on Day 16?**
A **multi-step agent loop** and an **Action Log**. **Done when one message triggers check then book, and every
step is visible in the log.**

**Q: What is the agent loop?**
**Think → act → observe, repeated.** The model decides on a tool (think), our code runs it (act), the result
goes back to the model (observe), and it decides again, until it writes the answer. Check → book → answer is 3 turns.

**Q: How do you stop an agent that loops forever?**
A hard limit: **5 model turns per answer**. On the last turn tools are switched off (`toolChoice: "none"`), so
it must write text. Without that, hitting the limit would give the customer an empty reply.

**Q: Isn't it risky to book from one message, without asking "are you sure"?**
Only a message that already has the service, date, time, name and mobile counts as a yes. If that exact time is
taken, the agent may not choose another one. And the server still re-checks everything (Day 15).

**Q: Did the AI ever do something wrong, and how did you fix it?**
Yes. Asked to book with no name or number, the model sometimes **invented both** and booked. The input was
well-formed, so validation passed. A prompt rule only makes that rarer, so the server now checks that the number
and name appear in the **customer's own messages**, and refuses with `missing_details` if not. In a later test the
model tried again and the server stopped it. **A valid value is not the same as a true one.**

**Q: What is in the log, and why not just use console logs?**
Run id, step, tool, input, output or error, milliseconds, channel. It is **data the business can read**, filtered
by `businessId`, not text on a server that only a developer sees.

**Q: How do you handle personal data in the log?**
Phone numbers are **masked before saving**, not when showing: what was never stored can't leak. The last 4 digits
stay, so staff can match an entry to a booking.

**Q: Does logging slow the answer down?**
No. Each save runs beside the stream; we only wait for them just before closing the response, because a
serverless function may be frozen after that. A failed save never breaks the answer.

**Q: How do you test a loop when the model is unpredictable?**
With a **fake model** that plays a script: call this tool, then that one, or never stop. The loop is tested
exactly and for free; the real model is tested on behaviour (was a booking made? are both steps logged?).

---

### Day 17: VAT invoices and leads

**Q: What did you build on Day 17?**
Two agent tools: **createInvoice** (a Saudi VAT invoice as a PDF) and **saveLead** (a customer who wants to be
contacted). **Done when the agent creates a correct VAT invoice PDF and saves a lead.**

**Q: How do you store money, and why?**
As **integers in halalas** (1 SAR = 100). Floating point can't store 0.1 exactly (0.1 + 0.2 ≠ 0.3), so sums
drift. 150 SAR is 15000; VAT is `Math.round(15000 × 15 / 100)` = 2250; total 17250, printed as 172.50.

**Q: Does the AI calculate the VAT?**
No. The tool returns **finished numbers** ("172.50 SAR"). Models are bad at arithmetic, and a wrong total on a
tax invoice is a legal problem. The model only repeats what the server calculated.

**Q: How do invoice numbers never repeat when two are issued at once?**
Number = highest + 1, and a **unique index on (business, number)**. If two requests pick the same number, the
database accepts one and refuses the other, which retries with the next number. The test issues 6 at once and
gets 6 different numbers with no gap.

**Q: What if the customer asks for the same invoice twice?**
They get the **same invoice**: a unique index allows one invoice per booking, so the tool is **idempotent**.

**Q: Who can get an invoice? Couldn't a stranger ask for someone else's?**
They need the **booking code and the mobile it was booked with**, and a wrong code or wrong mobile gives the
same answer, so nothing leaks. The mobile must also appear in the customer's own messages: in a test the model
invented one when the customer hadn't given it, and the server refused.

**Q: How does the customer open the PDF without an account?**
With a link that holds a **random 24-character secret** (18 random bytes), not the invoice number, which could
be guessed. The response is not cached or indexed, and the PDF shows only the last 4 digits of the mobile.

**Q: Why draw the PDF on request instead of saving the file?**
The invoice document is saved once and **never changes** (it copies the prices and names). The same data always
gives the same PDF, so there is no file storage to manage or leak. If PDFs became slow, we could cache them.

**Q: What was hard about Arabic in a PDF?**
pdfkit joins Arabic letters, but a line that mixes Arabic, English and numbers comes out in the wrong order. I
split each line into Arabic and Latin runs and draw them right to left, mirroring brackets. I used an Arabic
font with an open licence and bundled it with the API.

**Q: What is the QR code on the invoice?**
ZATCA phase 1: seller name, VAT number, time, total and VAT, each as tag-length-value, then base64. Phase 2
(signed XML sent to the tax authority) is not done yet.

**Q: How do you stop fake or duplicate leads?**
The name and mobile must be in the customer's own messages (the same check as bookings). If the same mobile
asks again while the lead is still "new", the lead is updated, so the team doesn't call twice.

**Q: The agent writes links in chat. Isn't that a phishing risk?**
Only an invoice link **on our own address** becomes clickable; any other link stays plain text. So text from a
document or the model can't turn into a button to a fake payment site.

---

### Day 18: Handover to a human

**Q: What did you build on Day 18?**
A **handover to a human**: an angry or unclear chat moves to **Needs human**, someone on the team takes it over
in the Inbox, and their replies appear in the customer's website chat.

**Q: How does the system know a customer is angry?**
The **model decides**, with a tool (`handOverToHuman`). Customers write Arabic, English, sarcasm and typos; a
list of angry words would miss most of it. The tool can only flag **this** chat, with a reason and a summary.

**Q: And "unclear"?**
A rule in the **server**: the second "I don't have that information" in a row hands the chat over. The model
can't count its misses across messages, but the saved chat can.

**Q: What happens to the AI after a handover?**
It **stops** in that chat (the business chose this). The customer's messages are saved for the team, and they
get "a team member will reply here", with the business phone. "Give back to AI" turns it on again.

**Q: Two staff press Take over at the same moment. What happens?**
Take over is **one conditional update**: "set me as the assignee, only if nobody else has it". MongoDB runs it
atomically, so one wins and the other gets **409**, "Huda is already handling this chat".

**Q: How do the staff's replies reach the website?**
After a handover the widget **polls** every 4 seconds (only while the tab is visible) for staff messages after
the last one it has. WebSockets need a server that stays connected; on Vercel's serverless functions polling is
simpler and cheap, because it only runs while a person has the chat.

**Q: Isn't that endpoint public? Could someone read other people's chats?**
It needs the chat's `cv_` id, 128 random bits only the visitor's browser has. An unknown id gets the same
answer as a chat that was never handed over ("ai", no messages), so a guesser learns nothing. It returns only
staff replies, not the whole chat.

**Q: Who can reply to customers?**
Owners and managers. Reviewers can read chats but get 403 on take over and reply. Another business gets 404.

---

### Day 19: Approvals for risky actions

**Q: What did you build on Day 19?**
An **approvals queue**. When a customer asks the agent to cancel, the agent saves a request instead of
cancelling. Someone on the team approves or rejects it, and the customer is told in their chat.

**Q: Why not just tell the model "ask before cancelling"?**
A prompt is a request, not a rule: a confused or tricked model can ignore it. Here the **tool itself can't
cancel**. It can only file a request, so the model has no way to cancel anything.

**Q: Two managers press Approve at the same moment. What happens?**
Deciding is one conditional update: "set approved, only if still pending". One wins. The other gets **409
already_decided**. The booking is cancelled only by the winner, so it is cancelled once.

**Q: The customer asks to cancel three times. Three requests?**
No. A **partial unique index** allows one pending request per booking, so the second and third get the same
request back. Decided requests don't count, so after a Reject they can ask again.

**Q: What if the booking was already cancelled when someone approves?**
The decision is saved first, then the cancel runs. If it can't, the request becomes **failed**, with the reason
("already cancelled" or "already started"), and the customer is told.

**Q: Why can reviewers approve?**
That's the reviewer role's job: reading the chats and checking the AI's actions. They still can't change
settings, knowledge or bookings.

---

## Part 3 — Quick-fire definitions

| Term | One-line answer |
|---|---|
| Hallucination | The model states something false with confidence, because it predicts likely text, not facts |
| RAG | Retrieve relevant chunks, put them in the prompt, generate an answer from them |
| Embedding | Numbers that represent meaning; similar meaning = similar vectors |
| Cosine similarity | How closely two vectors point the same way (1 = same meaning) |
| Vector index | A database index that finds the nearest vectors fast (approximate nearest neighbours) |
| Chunk overlap | Repeating a bit of text between chunks so a fact cut in half still appears whole in one chunk |
| Tool calling | The model asks the app to run a function with structured input, then uses the result |
| SSE | One-way server → browser stream over plain HTTP |
| Multi-tenant | Many customers share one system; their data is kept apart (here by `businessId`) |
| Idempotent | Doing it twice has the same effect as once (GET, PUT; a "book" must be made idempotent) |
| TTL index | MongoDB deletes documents automatically after a time (expired sessions) |
| Upsert | Update if it exists, insert if not, in one atomic operation |
| CORS | Browser rule about which websites may call an API and read the answer |
| CSRF | Another site making your browser send a logged-in request; stopped by SameSite + Origin check |
| XSS | Injected script running in your page; HttpOnly cookies keep the login safe from it |
| Shadow DOM | An isolated DOM subtree: outside CSS can't reach in, inside CSS can't leak out |
| Cursor pagination | "Give me the next items after this one" instead of "skip N" |
| Fail fast | Stop at startup with a clear error instead of failing later in a confusing way |
| Config-driven | Behaviour comes from stored settings, not code: change the data, the behaviour changes |
| Dynamic system prompt | A prompt assembled per request from fixed rules + per-tenant settings |
| Instruction hierarchy | System rules beat owner instructions, which beat the customer, which beats text in documents |
| Least privilege | Give a component (here: the model) only the tools and data it needs |
| Eventually consistent | A write becomes visible to reads (here: vector search) a little later, not instantly |
| Race condition | Two requests interleave so both see "free" and both write; fixed by making the write itself the check |
| Unique index | A database rule that refuses a second document with the same key: here, a lock on a time slot |
| Compensating action | Undoing an earlier write when a later one fails, instead of a transaction |
| Safe tool | A tool built for an untrusted caller: validated input, server-side checks, ownership, limits, minimal output |
| Enumeration | Learning which ids exist from different error messages; prevented by giving one answer for every "no" |
| Halalas | 1/100 of a riyal; money stored as integers to avoid rounding errors |
| Agent loop | Think → act → observe, repeated until the answer is ready |
| Step limit | The most model turns one answer may take: the brake on an agent |
| Audit log | An add-only record of what was done, by whom and when |
| Data minimisation | Store only the personal data you need; mask it before saving |
| VAT | Value-added tax; 15% in Saudi Arabia, added on top of the price |
| Simplified tax invoice | A B2C invoice: seller's VAT number, amounts, and the ZATCA QR code |
| TLV | Tag-length-value: how the ZATCA QR packs its 5 fields |
| Capability URL | A link whose long random secret is the permission to open it |
| Bidi text | One line that mixes right-to-left and left-to-right text |
| Lead | A possible customer who asked to be contacted |
| Human-in-the-loop | The AI handles what it can and hands the rest to a person at clear points |
| State machine | A few named states and the allowed moves between them (ai → needs_human → human → ai) |
| Optimistic concurrency | Update only if the data is still as you saw it; otherwise refuse (409) |
| Polling | Asking the server every few seconds whether something new happened |
| Guardrail | A rule outside the model that it can't get around (the tool can't cancel; it can only ask) |
| Approval queue | Risky actions wait as requests until a person says yes or no |
| Partial unique index | Unique only among some documents (here: only the waiting requests) |
