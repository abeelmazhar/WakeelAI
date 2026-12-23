# Wakeel AI

AI agents for businesses (support, bookings, invoices — Arabic & English). npm workspaces monorepo.

| Path | What | Stack |
|---|---|---|
| `apps/web` | Web app | Next.js 16 + Tailwind 4 |
| `apps/widget` | Embeddable chat widget (one script tag), built to `apps/web/public/widget.js` | Vite + React code (built with Preact), Shadow DOM |
| `apps/mobile` | Mobile app (Android/iOS) | Expo + React Native |
| `apps/api` | Backend | Node + Express 5 (runs on Vercel as a serverless function) |
| `packages/ai` | AI provider layer | Vercel AI SDK; `AI_PROVIDER` = gemini, groq, ollama or echo |
| `packages/shared` | Shared types/constants | TypeScript |

## Docs

- [docs/FEATURES.md](docs/FEATURES.md): what the product does, every feature and use case
- [docs/PROGRESS.md](docs/PROGRESS.md): day-by-day build log, decisions, and concepts explained (MERN, RAG, agents)
- [docs/INTERVIEW-QUESTIONS.md](docs/INTERVIEW-QUESTIONS.md): questions an interviewer may ask about this project, with short answers (updated every day)

## Getting started

```bash
npm install
cp apps/api/.env.example apps/api/.env        # then fill in your keys (links are in the file)
npm run check:keys   # tests every key, prints only OK or the reason it failed
npm run day2         # Day 2 demo: asks Gemini in English and Arabic
npm run dev          # API :4000 + dashboard :3000 (/en or /ar: /register, /login, /dashboard) + widget rebuilt on save (served at :3000/widget.js)
npm run test:day4    # Day 4: two businesses can't see each other's data (needs npm run dev running)
npm run test:day5    # Day 5: Arabic/English, RTL, language redirects (part 2 needs npm run dev running)
npm run test:day6    # Day 6: business settings save/reload, nested validation, logo, Ramadan hours (needs npm run dev running)
npm run test:day7    # Day 7: knowledge base uploads, text extraction (Arabic PDFs), FAQs (needs npm run dev running)
npm run test:day8    # Day 8: chunks + embeddings + a real Atlas vector search (needs npm run dev, GEMINI_API_KEY and npm run db:vector-index -w @wakeel/api once)
npm run test:day9    # Day 9: semantic search: 10 Arabic/English questions find the right chunk, filtered by business (same needs as Day 8)
npm run test:day10   # Day 10: the support agent answers with citations, refuses unknown questions, streams (needs npm run dev, GEMINI_API_KEY with AI_PROVIDER=gemini)
npm run test:day11   # Day 11: the website widget: public key, CORS from any site, allowed websites, streamed answers (needs npm run dev, GEMINI_API_KEY). Try it: /widget-test.html?key=wk_… (copy the key from Dashboard → Widget)
npm run test:day12   # Day 12: website chats are saved; the Inbox API (filters, read/unread, pages, isolation between businesses) (needs npm run dev, GEMINI_API_KEY). Then chat on the test page and open Dashboard → Inbox
npm run test:day13   # Day 13: tool calling: the tool registry, getBusinessHours (input checks, Saudi time, special days, isolation) and the real agent calling it for "Are you open on Friday?" (needs npm run dev, GEMINI_API_KEY)
npm run test:day14   # Day 14: the Agent Builder: settings API (defaults, validation, roles, isolation, widget header) and the real agent following its name, reply language, instructions and tool switches (needs npm run dev, GEMINI_API_KEY)
npm run test:day15   # Day 15: bookings: services API, free times, no double booking (race), overlap undo, limits, cancel rules, staff cancel, and the real agent booking and cancelling from chat messages (needs npm run dev, GEMINI_API_KEY)
npm run test:day16   # Day 16: the agent loop (fake model: steps, limit, failures), made-up customer details refused, phone masking, the Action Log API, and the real agent checking then booking from ONE message with both steps logged (needs npm run dev, GEMINI_API_KEY)
npm run test:day17   # Day 17: VAT invoices and leads: the VAT maths, invoice numbers at the same moment, one invoice per booking, the PDF's text and ZATCA QR, the customer's link, roles, leads, and the real agent issuing an invoice and saving leads (needs npm run dev, GEMINI_API_KEY)
npm run test:day18   # Day 18: handover to a human: the paused AI, the Needs human filter, take over and reply, one person at a time, roles, the widget's updates, the stuck rule, and the real agent handing over an angry customer and an Arabic "real person" request (needs npm run dev, GEMINI_API_KEY)
npm run test:day19   # Day 19: approvals: the agent's cancel waits for Approve or Reject, one request per booking, one decision per request, reviewers decide, the customer is told in English or Arabic, and the real agent sending a request (needs npm run dev, GEMINI_API_KEY)
npm run typecheck -w @wakeel/web   # After Day 10: TanStack Query hooks and pages type-check (then open the dashboard: pages show skeletons, revisits are instant)
npm run dev:mobile   # scan the QR code with the Expo Go app on your phone
```

For the phone to reach the API, set `EXPO_PUBLIC_API_URL` in `apps/mobile/.env` to your computer's LAN IP (or the deployed API URL).

## Deployment (Vercel, free Hobby plan)

Two Vercel projects from this one repo:

- **web** — Root Directory `apps/web`
- **api** — Root Directory `apps/api` (set `GEMINI_API_KEY` in its environment variables)

Set `NEXT_PUBLIC_API_URL` on the web project to the api project's URL.

Both projects are connected to this GitHub repo: every push to `main` deploys to production, and other branches get preview URLs.

Live:
- Web: https://wakeel-web-sooty.vercel.app
- API: https://wakeel-api-three.vercel.app/api/health
