150 SAR + 15% VAT = 172.50 SAR. Easy for you. I still don't let my AI agent calculate it.

Day 17 of building Wakeel AI in public: VAT invoices and leads. A customer writes "Can I get the invoice for my appointment?" with the booking code and mobile number. The agent replies with an invoice number, the total and a link to a PDF in Arabic and English.

How it works:

🔹 The AI never does the maths. The server calculates the VAT and hands the model finished text: "172.50 SAR". A wrong total on a tax invoice is a legal problem, not a typo.
🔹 Money is stored as whole numbers. 150 SAR is saved as 15000 halalas, because computers can't store 0.1 exactly. In JavaScript, 0.1 + 0.2 is not 0.3.
🔹 Invoice numbers never repeat. I issued 6 invoices at the same moment and got 6 different numbers. Ask twice for the same booking and you get the same invoice, not a second one.
🔹 A private link. It holds a long random secret instead of the invoice number, so nobody can guess the next customer's invoice. The PDF shows only the last 4 digits of the mobile.
🔹 Leads. "Can your team call me about implants?" The agent saves the name, number and need, and the business gets a list of people to call back.

The hardest part was not the VAT. It was Arabic in a PDF. The letters joined correctly, but any line mixing Arabic, English and numbers came out in the wrong order, with the brackets reversed. I had to split each line into Arabic and English pieces and draw them from right to left myself.

Lesson of the day: a new rule can change old behaviour. I told the agent to offer a call back when it can't help. Then an older test caught it answering "Do you sell cars?" instead of saying "I don't know". I narrowed the rule, and the test passed again. Always rerun the old tests.

What it doesn't do yet: the invoice has the ZATCA phase 1 QR code, but it is not sent to the tax authority. That is phase 2.

46 out of 46 checks pass. ✅

Next up: handing a chat over to a human when the AI is not enough.

Developers: what is one thing you would never let an AI model calculate or decide?

#BuildInPublic #AI #AIAgents #ToolCalling #GenerativeAI #NodeJS #TypeScript #MongoDB #ZATCA #VAT #EInvoicing #SaaS
#SaudiArabia #KSA #Riyadh #Jeddah #SaudiTech #Vision2030 #SaudiJobs #RiyadhJobs #TechJobsKSA #SoftwareEngineer #FullStackDeveloper #OpenToWork
