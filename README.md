# Wakeel AI

AI agents for businesses (support, bookings, invoices — Arabic & English). npm workspaces monorepo.

| Path | What | Stack |
|---|---|---|
| `apps/web` | Web app | Next.js 16 + Tailwind 4 |
| `apps/mobile` | Mobile app (Android/iOS) | Expo + React Native |
| `apps/api` | Backend | Node + Express 5 (runs on Vercel as a serverless function) |
| `packages/ai` | AI provider layer | Google Gemini free tier (falls back to an echo stub with no key) |
| `packages/shared` | Shared types/constants | TypeScript |

## Docs

- [docs/FEATURES.md](docs/FEATURES.md): what the product does, every feature and use case
- [docs/PROGRESS.md](docs/PROGRESS.md): day-by-day build log, decisions, and concepts explained (MERN, RAG, agents)

## Getting started

```bash
npm install
cp apps/api/.env.example apps/api/.env        # then fill in your keys (links are in the file)
npm run check:keys   # tests every key, prints only OK or the reason it failed
npm run day2         # Day 2 demo: asks Gemini in English and Arabic
npm run dev:api      # http://localhost:4000/api/health
npm run dev:web      # http://localhost:3000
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
