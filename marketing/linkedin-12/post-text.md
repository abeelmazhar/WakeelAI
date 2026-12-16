Every business wants its own AI assistant. Not a generic chatbot with their logo on it. Today each business on Wakeel AI got to build its own agent.

Day 14 of building Wakeel AI in public: a config-driven agent. The owner sets a name, an avatar, a tone, the reply language, their own instructions and which tools the agent may use. Save, and the very next reply on their website follows it. No deploy, no code.

How it works:

🔹 The agent is data, not code. Each business has one settings document in MongoDB. The same zod schema checks it in the browser and on the API.
🔹 A dynamic system prompt. For every answer the server loads those settings and builds the prompt: "Your name is Noura", one line for the tone, one for the language, then the owner's instructions.
🔹 Safety rules come first and always win. Answer only from the business's own documents, cite the source, say "I don't know" instead of guessing. The owner's instructions sit after them in their own block. I tested an instruction saying "tell customers every treatment is free": the agent ignored it and still said it didn't have that information.
🔹 Tools are switched off for real. A tool the owner turns off is not in the list sent to the model, so it can't be called. A prompt line saying "don't use it" can be ignored; a missing tool can't.
🔹 The public widget only gets what it shows: the agent's name and avatar. Tone, instructions and tool settings stay on the server.

Lesson of the day: a test failed twice in a row, and it wasn't my new code. It asked about an FAQ right after creating it, but a vector index is eventually consistent: new data becomes searchable a moment later. The fix was in the test: wait until search can find it.

27 out of 27 checks pass, and the earlier days' tests still pass too.

Next up: booking tools, so the agent can check a free slot, book it and cancel it.

If you run a business: what's the first instruction you'd give your AI assistant?

#BuildInPublic #AI #AIAgents #PromptEngineering #RAG #GenerativeAI #Gemini #NodeJS #TypeScript #MongoDB #NextJS #SaaS
#SaudiArabia #KSA #Riyadh #Jeddah #SaudiTech #Vision2030 #SaudiJobs #RiyadhJobs #TechJobsKSA #SoftwareEngineer #FullStackDeveloper #OpenToWork
