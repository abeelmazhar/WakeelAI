Two businesses. One database. Zero shared data. 🔐

Day 4 of building Wakeel AI in public: accounts, login and roles.

Wakeel AI is multi-tenant. A dental clinic and an auto-parts shop can use the same system, on the same database, and still never see each other's data. Getting that right on day one matters more than any feature I'll build later.

Here's how it works:

🔹 Every record carries a businessId, and the API takes it from the user's session, never from the request. You can't "ask" for another business's data. You can only ever get your own.
🔹 If Business B requests one of Business A's records by ID, the answer is 404, not 403. We don't even confirm it exists.
🔹 Three roles (Owner, Manager, Reviewer) enforced by middleware. The UI hides what you can't do, but the server is the real gate.

I chose cookie sessions over JWT, and here's why:

🍪 The browser holds only a random token in an HttpOnly cookie, so page JavaScript can't read it.
🍪 The database stores only a SHA-256 hash of that token. A leaked database doesn't leak logins.
🍪 Logout and removing a team member take effect instantly. With JWT, a token stays valid until it expires.
🍪 The trade-off: cookies are sent automatically, so I added CSRF protection (SameSite=Lax plus an Origin check).

Passwords use bcrypt, and "no such email" and "wrong password" get the same message and the same response time, so nobody can probe which emails have accounts.

Then I tried to break it. An automated test creates two real businesses and attacks the rules: reading across tenants, injecting another businessId in the request body, a reviewer trying owner actions, a request from a fake website, reusing a cookie after logout.

24 out of 24 checks pass. ✅

The lesson I keep relearning: in a SaaS, data isolation isn't a feature. It's the foundation everything else stands on.

Next up: Arabic and English across the whole product with right-to-left support, then business hours for the agents (yes, including Ramadan timings).

How do you handle multi-tenancy in your projects: one shared database, or a database per customer?

#BuildInPublic #AI #SaaS #NodeJS #TypeScript #MongoDB #WebSecurity #MERN #NextJS #SaudiArabia
