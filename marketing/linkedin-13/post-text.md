Five customers tap "book 7 PM" in the same instant. How many get the appointment? Exactly one. Today my AI agent learned to book, and it can't double-book.

Day 15 of building Wakeel AI in public: booking tools. A customer writes "I'd like a teeth cleaning on Saturday at 5 PM". The agent checks the real calendar, asks for a name and mobile number, books it and replies with a booking code. Customers can cancel in the chat too.

Until now my agent only read data. A tool that changes data needs stricter rules:

🔹 The database says no, not the AI. Every booking reserves 30-minute slots, and a unique index in MongoDB allows each slot only once per business. I fired 5 requests at the same time: 1 booking, 4 polite refusals with other free times.
🔹 No half bookings. A 60-minute visit needs two slots. If the second one is taken, the first is released again.
🔹 The server never trusts the model. Opening hours, date limits and the phone number are checked again on every booking. In one test the model really tried to book 3 AM. The server refused, and the agent offered 9:00, 9:30 and 10:00 AM instead.
🔹 Cancelling needs the booking code and the same mobile number. If either is wrong, the answer is identical, so nobody can fish for valid codes.
🔹 A refusal is a result, not a crash. The tool returns the reason and other free times, so the agent can keep helping.

Lesson of the day: an Arabic test failed on a correct answer. The agent said "لا، لسنا مفتوحين يوم الجمعة" (no, we're not open on Friday), but my test was looking for the word "closed". A model says the same thing differently each time, so test the meaning, not one exact word.

46 out of 46 checks pass, and the earlier days' tests still pass too.

Next up: a multi-step agent, so one message is enough to check a time and book it.

If you run a business: would you let an AI book appointments directly, or only suggest a time?

#BuildInPublic #AI #AIAgents #ToolCalling #GenerativeAI #Gemini #NodeJS #TypeScript #MongoDB #SystemDesign #SaaS
#SaudiArabia #KSA #Riyadh #Jeddah #SaudiTech #Vision2030 #SaudiJobs #RiyadhJobs #TechJobsKSA #SoftwareEngineer #FullStackDeveloper #OpenToWork
