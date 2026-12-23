My AI agent invented a customer. A made-up name, a made-up mobile number, and a real booking in the calendar.

Day 16 of building Wakeel AI in public: a multi-step agent and an Action Log. Now one message is enough: "Please book a teeth cleaning on Thursday at 5 PM. I'm Sara Ahmed, 0551234567." The agent checks the time, books it and replies with the booking code.

How it works:

🔹 Think, act, observe. The model asks for a tool, sees the result, then decides the next step. Check the time → it's free → book it → write the answer.
🔹 A brake. The agent gets at most 5 turns per answer. On the last turn its tools are switched off, so the customer always gets a reply instead of silence.
🔹 An Action Log. Every tool call is saved with its step, input, result and time. The chat shows what the agent said; the log shows what it did.
🔹 Privacy first. Phone numbers are masked before they are saved. I even found one hiding inside an error message, because the error repeated the whole input.

Now, the invented customer. I wrote "Book me a cleaning at 18:00 please", with no name and no number. Sometimes the agent asked for them. Sometimes it filled in the blanks itself and booked. The number looked perfectly valid, so validation let it through.

The fix is on the server, not in the prompt: a booking is refused unless the mobile number appears in the customer's own messages. The name is checked the same way when both are written in the same alphabet. Then the agent has to ask.

Lesson of the day: valid is not the same as true. And that test passed the first time and failed on the second run, so one green run proves very little with AI.

28 out of 28 checks pass, and the earlier days' tests still pass too.

Next up: VAT invoices as PDFs and saving leads, right from the chat.

Developers: how do you catch an AI agent that fills in missing details by itself?

#BuildInPublic #AI #AIAgents #AgenticAI #ToolCalling #LLM #GenerativeAI #Gemini #NodeJS #TypeScript #MongoDB #SaaS
#SaudiArabia #KSA #Riyadh #Jeddah #SaudiTech #Vision2030 #SaudiJobs #RiyadhJobs #TechJobsKSA #SoftwareEngineer #FullStackDeveloper #OpenToWork
