I cut my chunk size in half, and search went from 8/10 to 10/10. ✂️

Day 9 of building Wakeel AI in public: semantic search, the "R" in RAG.

Yesterday the knowledge base learned to store meaning. Today it learned to answer: "Which part of this business's documents answers this question?"

A customer asks: "Which dentist does root canals?"
Wakeel turns the question into 768 numbers, asks the vector index for the closest chunks of THIS business only, and returns them with the file name, page and a score.

I didn't guess the settings. I wrote 10 real questions (5 English, 5 Arabic) and measured:

🔹 Chunk size. At 1,000 characters, only 8 of 10 questions found the right chunk first. The dentist list was mixed with the address and opening hours, so it matched nothing well. At 500 characters: 10 of 10. Old documents are marked "not searchable yet" and re-cut with one click.
🔹 A score cut-off. Right answers scored 0.82 to 0.93. Unrelated questions (weather in Paris, capital of Japan) scored at most 0.77. So 0.8 marks a match as "strong".
🔹 The surprise. "How much is a heart transplant?" scored 0.825 against the clinic's price list, just like a right answer. A number can't tell you the answer is missing. The search finds the price list; tomorrow's AI agent has to read it and say "I don't know."
🔹 Tenant isolation. The business ID filters inside the vector search, not after it. Another company's documents can never appear, or push yours out of the top 5.
🔹 One bug found by load. When Google's free quota ran out, the app showed "failed" instead of "busy". The AI SDK wraps the real error after its retries, so the HTTP status was hidden one level down. Fixed.

There's also a "Test search" tab in the dashboard: business owners type a question and see exactly what the agent will read. If the right chunk doesn't come up, they know to add an FAQ.

32 out of 32 checks pass. ✅

The lesson: RAG quality isn't the model. It's chunk size, measured on your own data.

Next up: the support agent itself. It answers from these chunks, cites the source, and streams the reply.

If you've built RAG: how do you handle questions that "look" relevant but aren't?

#BuildInPublic #AI #RAG #VectorSearch #SemanticSearch #MongoDB #Gemini #TypeScript #SaaS #NodeJS
#SaudiArabia #KSA #Riyadh #Jeddah #SaudiTech #Vision2030 #SaudiJobs #RiyadhJobs #TechJobsKSA #SoftwareEngineer #FullStackDeveloper #OpenToWork
