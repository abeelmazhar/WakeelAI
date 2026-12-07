One dashboard. Two directions. ⇄

Day 5 of building Wakeel AI in public: Arabic and English, with a layout that truly mirrors right-to-left.

Wakeel AI is for businesses in Saudi Arabia, so Arabic can't be an afterthought. Translating the words is the easy part. The real work is making the whole interface flip: sidebar on the right, text aligned right, "forward" arrows pointing left, while emails and English names still read left-to-right.

Here's how I built it:

🔹 The language lives in the URL (/en/dashboard, /ar/dashboard). The server knows the language before it renders, so it sends dir="rtl" and Arabic text in the very first HTML. No flash of English, no hydration mismatch, and both languages are prebuilt as static pages.
🔹 Start and end, not left and right. With logical CSS (margin-start, padding-end, text-start), one dir attribute mirrors the entire layout. Only arrows needed a manual flip.
🔹 Typed translations with react-i18next. If the Arabic file is missing a single key, the build fails. You can't ship a half-translated screen.
🔹 Errors in the user's language. The API returns stable error codes (invalid_credentials, too_small), and the dashboard translates the code, never the English sentence.
🔹 Smart defaults. A visitor whose phone is in Arabic lands on /ar automatically, and their choice is remembered next time.

My favourite detail: English has 2 plural forms ("1 member", "5 members"). Arabic has 6: zero, one, two, few (3–10), many (11–99) and other (100+). "عضوان" (two members) is its own word. The dashboard now picks the right form every time.

16 out of 16 language and RTL checks pass. ✅

The lesson: localisation isn't a translation file. It's layout, typography, plurals, mixed-direction text and error messages, designed in from day one.

Next up: the business profile and settings, including working hours with Ramadan and Eid timings.

If you've built for Arabic or Hebrew users: what was the trickiest RTL bug you ran into?

#BuildInPublic #AI #SaaS #NextJS #React #i18n #RTL #Arabic #TypeScript #SaudiArabia
