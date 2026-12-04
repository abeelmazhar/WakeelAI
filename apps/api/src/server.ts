/** Local entry point: `npm run dev:api` runs this file. On Vercel, api/index.ts is used instead. */
import { app } from "./app.js";
import { env } from "./config/env.js";

app.listen(env.PORT, () => {
  console.log(`Wakeel AI API listening on http://localhost:${env.PORT}  (health: /api/health)`);
});
