An AI that guesses your opening hours is worse than one that says "I don't know". Today my agent stopped guessing: it can now use tools.

Day 13 of building Wakeel AI in public: tool calling. When a customer asks "Are you open on Friday?", the agent doesn't search a PDF or invent an answer. It asks my server to check the real hours.

How one tool call works:

🔹 The model asks, the server acts. Gemini never runs code or touches the database. It replies with a request like getBusinessHours({ from: "2026-12-18" }). My server checks it, runs it, and sends the result back. Then Gemini writes the answer.
🔹 The server decides what the tool can see. The business id is bound in by the server, never sent by the model. Even a tricky prompt can't make the tool read another clinic's hours.
🔹 zod checks every input. A date like 2026-02-30, or one more than a year ahead, is rejected before the tool runs.
🔹 The prompt knows "now". It includes today's date and time in Saudi Arabia, so "Friday" becomes a real date, and "open now?" is answered in Riyadh time, not the server's time.
🔹 A tool registry. Adding a new ability is one new file plus one line in a list. Booking tools (check a slot, book, cancel) are next.
🔹 The owner can see it. Each saved reply records which tools were used, and the Inbox shows a "Checked your opening hours" chip.

Lesson of the day: prompt exceptions spread. I wrote "facts from a tool need no source number", and the model started skipping citations for document answers too. The fix was a rule that names exactly what it covers: "Every fact from a source MUST cite it. The only facts without a number are those returned by a tool."

And a bonus bug from production: the live agent kept saying "I don't have that information". The database name in my Vercel settings started with an invisible Tab, so the app was reading an empty database. Now every environment value is trimmed on startup.

25 out of 25 tool checks pass, and the earlier days' tests still pass.

Next up: an Agent Builder, so each business can set its agent's name, tone, language and which tools it may use.

Developers: when your AI agent uses tools, what's your rule for what the model is allowed to decide?

#BuildInPublic #AI #AIAgents #ToolCalling #RAG #GenerativeAI #Gemini #NodeJS #TypeScript #MongoDB #Vercel #SaaS
#SaudiArabia #KSA #Riyadh #Jeddah #SaudiTech #Vision2030 #SaudiJobs #RiyadhJobs #TechJobsKSA #SoftwareEngineer #FullStackDeveloper #OpenToWork
