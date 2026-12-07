"Are you open right now?" sounds like an easy question. In Saudi Arabia during Ramadan, it isn't. 🌙

Day 6 of building Wakeel AI in public: business settings, with working hours that understand Ramadan and Eid.

An AI agent that answers customers has to know when the business is open. A typical Saudi clinic or shop doesn't run 9 to 5:
• Split shifts: 09:00–13:00, then 16:00–22:00
• Friday: evening only
• Ramadan: 10:00–16:00, then 21:00 until 2 AM
• Eid: closed

So "open at 1 AM?" can depend on yesterday's shift, and the dates move every year because they follow the Hijri calendar.

Here's how I built it:

🔹 One nested schema for the whole form. Business → week → day → shifts, plus special periods with their own shifts. I wrote it once with zod in a shared package. The browser uses it for instant feedback, and the API runs the same rules again for safety. Every error carries a path (weeklyHours.sun.shifts.1.to), so it appears under the exact time box, in Arabic or English.
🔹 Rules that span fields. "Shifts can't overlap", "only the last shift may cross midnight", "two holiday periods can't overlap". One surprise: zod skips object-level checks when an inner field already failed. One option fixed it, and now the owner sees every problem at once.
🔹 Ramadan and Eid dates with zero libraries. JavaScript's built-in Intl API knows the Umm al-Qura calendar (Saudi Arabia's official one). Wakeel scans the next 400 days and suggests Ramadan 1448 (from 8 Feb 2027), Eid al-Fitr and Eid al-Adha. The owner can adjust them after the moon sighting.
🔹 Always Riyadh time. The server runs in UTC, but "open now" is computed in Asia/Riyadh, including that overnight Ramadan shift from the evening before.
🔹 Safe logo uploads. The API reads the file's first bytes (its real type, not its name), refuses SVG, then sends it to Cloudinary with a signed request. Free, no SDK.

A live preview shows the next 7 days exactly as a customer would hear them, with Gregorian and Hijri dates side by side. It uses the same functions the AI agent will use, so what the owner sees is what the agent will say.

41 out of 41 settings checks pass. ✅

The lesson: "working hours" looks like a simple form. For a real market it's calendars, time zones, overnight shifts and validation rules that talk to each other.

Next up: the knowledge base, so businesses can upload their PDFs and FAQs for the agent to learn from.

If you've built scheduling for the Middle East: how did you handle Ramadan hours?

#BuildInPublic #AI #SaaS #TypeScript #Zod #NextJS #Ramadan #SaudiArabia #WebDevelopment #React
