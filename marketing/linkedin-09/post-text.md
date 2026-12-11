One line of HTML. That's all a business needs to add my AI agent to its website:

<script src="…/widget.js" data-key="wk_…" defer></script>

Day 11 of building Wakeel AI in public: the embeddable chat widget. A clinic pastes that one line, and a chat bubble appears on their site. It answers customers from the clinic's own documents, with sources, in Arabic or English.

What sounds simple turned into the most "browser" day so far:

🔹 Their CSS must not break my widget. Websites have rules like `button { background: red }`. I made a test page with exactly that bad rule. The widget lives inside a Shadow DOM, so its styles stay in and the site's styles stay out. The bubble stayed in the business's own colour.
🔹 Two CORS rules in one API. The dashboard only allows my own domain with cookies. The widget must work on any website, so its public routes allow every origin but never send cookies. The key in the script is public, like a Stripe publishable key. It can only ask questions, never change data. Owners can also lock it to their own domains.
🔹 99 KB → 12 KB. My first build pulled in zod (my validation library) because of one shared helper. I moved the stream reader into a small zod-free file, imported types only, and swapped React for Preact (same code, ~4 KB). The script is now 12 KB gzipped, so it barely slows the business's page.
🔹 Arabic just works. With lang="ar" the whole widget flips right-to-left: bubble, text and input.
🔹 One brain, two doors. The dashboard test chat and the website widget share the same answer function, so both get citations, "I don't know" and word-by-word streaming (SSE).

The bug of the day: everything passed on my laptop, but Vercel failed with "vite: command not found". The web app builds the widget first, but Vercel only installed the web app's own dependencies, and Vite belonged to the widget. My laptop hid the problem because the whole monorepo was installed there. Fix: the web app lists the build tools it really uses. Lesson: in a monorepo, every app must declare what its own build needs.

30 out of 30 checks pass: config, CORS, blocked origins, new keys, and streamed answers in both languages. ✅

Next up: saving every conversation and an Inbox so the business can read what customers asked.

Would you trust a 12 KB script from a startup on your website? What would you check first?

#BuildInPublic #AI #RAG #GenerativeAI #WebDevelopment #JavaScript #TypeScript #React #Preact #NextJS #SaaS
#SaudiArabia #KSA #Riyadh #Jeddah #SaudiTech #Vision2030 #SaudiJobs #RiyadhJobs #TechJobsKSA #SoftwareEngineer #FullStackDeveloper #OpenToWork
