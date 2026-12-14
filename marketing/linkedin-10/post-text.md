A chatbot that forgets every conversation is a black box. Today my AI agent got a memory, and the business got an Inbox.

Day 12 of building Wakeel AI in public: every website chat is now saved, and the owner can read what customers asked, what the agent answered, and which questions it couldn't answer.

How one question gets saved:

🔹 A random id per visitor. The widget makes a 128-bit conversation id once per browser tab. No login, no cookies, no personal data.
🔹 Save before and after. The API saves the question first, then the AI streams its answer, then the reply is saved too, with the sources it cited. That last save happens before the stream closes, because serverless functions (Vercel) can be frozen the moment the response ends.
🔹 One atomic "upsert". "Update the conversation, or create it if it's new" in a single MongoDB operation. If two messages race to create the same chat, the loser just retries as an update.
🔹 Failed answers count too. If the AI is busy or the agent says "I don't know", the Inbox shows a gold "not answered" badge, with a shortcut to add the missing FAQ. The business learns exactly what its knowledge base is missing.
🔹 Every query is scoped to the logged-in business. One clinic can never read another clinic's chats, and the visitor's secret id never leaves the server.

The lesson of the day was about deployment, not code. I added all the keys to Vercel, but the live API still said "echo mode, no database". Two reasons: one variable was missing (so the code used its safe default) and environment variables only apply after a redeploy. My /api/health endpoint reports the AI provider and database state without showing any secrets, so the fix was visible in seconds. Phase 1 is now live: Gemini answering, MongoDB connected. ✅

34 out of 34 checks pass, and the earlier days still pass too.

Next up: tool calling, so the agent can do things (like check a booking), not just answer.

If you run a business: which would you read first, the questions your AI answered, or the ones it couldn't?

#BuildInPublic #AI #RAG #GenerativeAI #MongoDB #NodeJS #TypeScript #Serverless #Vercel #NextJS #SaaS
#SaudiArabia #KSA #Riyadh #Jeddah #SaudiTech #Vision2030 #SaudiJobs #RiyadhJobs #TechJobsKSA #SoftwareEngineer #FullStackDeveloper #OpenToWork
