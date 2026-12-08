A customer asks in Arabic: "كم سعر زراعة الأسنان؟" (How much is a dental implant?)
The answer sits in an English price list. Not one word in common. 🔍

Day 8 of building Wakeel AI in public: making the knowledge base searchable by meaning.

Keyword search fails here. "زراعة" never appears next to "implant". So instead of matching words, Wakeel now matches meaning, with embeddings.

An embedding is a list of numbers that describes what a text means. Texts with similar meaning get similar numbers, even in different languages. On a real clinic guide:
• Arabic question vs the Arabic price line: 0.86 similarity
• Arabic question vs the English price line: 0.78
• Arabic question vs "Parking is free in the basement": 0.41

Here's how I built it:

🔹 Chunking. One vector for a 6-page PDF is a blurry average of everything. So each document is cut into pieces of about 1,000 characters, with 150 characters of overlap so no sentence loses its context. A chunk never crosses a page, so the agent can later say "see page 2". It splits at paragraphs and sentences, including the Arabic question mark ؟.
🔹 Embeddings. Each chunk becomes 768 numbers with Google's gemini-embedding-2, on the free tier. I tested two models on the same clinic text before choosing, and used 768 numbers instead of 3,072: a quarter of the storage, with little quality loss.
🔹 Vector index. Every chunk is its own record in MongoDB Atlas, with an Atlas Vector Search index on top. It finds the closest vectors without comparing every chunk. The business ID is a filter inside the index, so one company's search can never see another company's documents.
🔹 Never lose a file. Embedding happens during the upload. If the free API is busy, the file is still saved, marked "not searchable yet", and can be retried with one click.

The 6-page clinic guide became 11 chunks. A real vector search ranks the implant price first, in English and in Arabic. ✅

37 out of 37 checks pass.

The lesson: "search" sounds like one feature. In practice it's chunk size, overlap, page borders, vector size, and making sure tenants stay separate inside the index itself.

Next up: the search API, which returns the best chunks for a question, with file name and page.

If you've built RAG: what chunk size worked best for you?

#BuildInPublic #AI #RAG #Embeddings #VectorSearch #MongoDB #Gemini #TypeScript #SaaS #SaudiArabia
