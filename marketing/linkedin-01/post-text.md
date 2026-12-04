I'm building Wakeel AI in public: 30 days, one feature a day. 🚀

Wakeel (وكيل) means "agent". The idea: small businesses get the same questions all day ("Are you open on Friday?", "How much is a cleaning?", "Can I book for tomorrow?"). Wakeel AI gives them an AI agent that answers in Arabic and English from the business's own documents, books appointments, creates VAT invoices, and hands the chat to a human when needed.

Days 1–3 are done. Here's what's built:

🔹 A TypeScript monorepo: Express API, Next.js dashboard, an embeddable chat widget, and an Expo mobile app
🔹 An AI layer built on the Vercel AI SDK. One env variable switches between Gemini, Groq, or a local model with Ollama
🔹 An API foundation: zod validation at the edge, request IDs for tracing, one central error handler that never leaks internals, and config that fails fast at startup
🔹 MongoDB Atlas with a pooled connection and a health check
🔹 A chat widget that drops onto any website with one script tag, isolated inside a Shadow DOM
🔹 Auto-deploys to Vercel on every push, all on free tiers

3 things that surprised me:

1️⃣ Models disappear. The Gemini model I chose on Day 1 was closed to new users by Day 2, even though it still appeared in the model list. Now my key checker sends a real request instead of trusting the list, and switching provider is one line.

2️⃣ Without data, AI invents. Asked "Are you open on Friday?" with no business info, two different models confidently said "Yes!" That's exactly why the next phase is RAG: answers grounded in the business's real documents, with sources.

3️⃣ Check what the AI received before blaming the AI. An Arabic question got a strange answer. The real bug was that my test command broke the Arabic text before it ever reached the API. A simple "echo" provider (no AI, just repeats the message) found it in seconds.

Next up: accounts, login with JWT, and multi-tenancy, so two businesses can never see each other's data.

If you're building with LLMs too, I'd love to hear: how do you handle model changes and hallucinations?

#BuildInPublic #AI #GenerativeAI #RAG #NodeJS #TypeScript #MERN #NextJS #MongoDB #SaudiArabia
