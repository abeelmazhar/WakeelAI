"This is the third time you messed up my appointment. I'm really angry!"

The best thing my AI agent can do with this message is stop talking.

Day 18 of building Wakeel AI in public: handover to a human. When a customer is upset or asks for a person, the agent says sorry, moves the chat to "Needs human", and a real team member replies from the Inbox. The customer stays in the same chat window.

How it works:

🔹 The AI decides who is angry. A list of angry words would miss sarcasm, typos and Arabic. "أبغى أكلم موظف حقيقي" (I want to talk to a real employee) goes to a person too.
🔹 The server decides who is stuck. Two "I don't know" answers in a row, and the chat is handed over. The model can't reliably count its own misses, but the saved chat can.
🔹 Then the AI goes quiet. New messages are saved for the team, and the customer is told that a person will reply. An upset customer should not get more AI.
🔹 One chat, one person. If two team members press "Take over" at the same moment, one gets the chat and the other sees who is already handling it.
🔹 The team can give the chat back. One click, and the AI answers again.

The team's replies reach the website by polling: the chat asks for new messages every 4 seconds, and only after a handover. WebSockets are faster, but they need a connection that stays open, and my serverless hosting is not built for that.

Lesson of the day: two rules can fight each other. "Asks to talk to the team" used to mean "save a lead". Now it can also mean "I need a person right now". So each rule also has to say when it is NOT the right one: call me later is a lead, talk to me now is a handover.

What it doesn't do yet: no email or sound alert. The team sees a count of waiting chats in the Inbox.

26 out of 26 checks pass. ✅

Next up: an approvals queue, so a person can say yes or no before the agent does something important.

If you run a business: when should an AI stop and call a human?

#BuildInPublic #AI #AIAgents #HumanInTheLoop #CustomerService #CustomerExperience #GenerativeAI #NodeJS #TypeScript #MongoDB #SaaS
#SaudiArabia #KSA #Riyadh #Jeddah #SaudiTech #Vision2030 #SaudiJobs #RiyadhJobs #TechJobsKSA #SoftwareEngineer #FullStackDeveloper #OpenToWork
