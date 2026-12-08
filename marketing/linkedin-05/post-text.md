My code read Arabic PDFs backwards. Every word, every line. 🔄

Day 7 of building Wakeel AI in public: the knowledge base. Businesses upload their PDFs, Word files and FAQs, and the AI agent learns from them.

Before an agent can answer "how much is a cleaning?", it needs the clinic's price list as clean text. The upload part was easy. Getting the text out was the real work.

Here's what happens when a file comes in:

🔹 Check the real type. The API reads the file's first bytes, not its name. A PDF starts with "%PDF-", a Word file is a ZIP with word/document.xml inside. An image renamed to .pdf is refused.
🔹 Fingerprint it. Each file gets a SHA-256 hash, and the database has a unique index on (business, hash). Upload the same file twice, even under a new name, and Wakeel tells you which file it already is.
🔹 Text first, storage second. If the PDF is password-protected or broken, nothing is saved. Only then does the original go to private Cloudinary storage, and the text goes to MongoDB, page by page, so the agent can later say "see page 2".
🔹 Downloads go through the API, which checks the login and keeps the Arabic file name intact.

Now the hard part. A PDF doesn't store text. It stores glyphs and their positions on the page. For Arabic, the standard extractor gave me letters in reverse order, in special "presentation form" characters that no search engine would match.

So I rebuilt each line myself:
• Group the pieces into lines by their vertical position
• For Arabic lines, sort right to left, but keep numbers like "300" left to right
• Normalise the presentation forms back into normal Arabic letters (Unicode NFKC)
• Drop tanween marks drawn as separate pieces, which were splitting lines and adding stray spaces
• Skip a hidden zero-width space that sat in the middle of a word

Result: "تنظيف الأسنان يكلف 300 ريال ويستغرق حوالي 45 دقيقة." reads exactly like the original. ✅

44 out of 44 knowledge base checks pass.

The lesson: "upload a file" sounds like a tutorial exercise. In a bilingual product, it's file types, duplicates, privacy and right-to-left text that doesn't want to come out in order.

Next up: splitting this text into chunks and creating embeddings, so the agent can search it by meaning.

Have you ever had to extract Arabic or other right-to-left text from PDFs? What worked for you?

#BuildInPublic #AI #SaaS #TypeScript #NodeJS #RAG #Arabic #SaudiArabia #WebDevelopment #MongoDB
