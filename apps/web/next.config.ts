import type { NextConfig } from "next";

/**
 * Where the Express API lives. Locally: http://localhost:4000.
 * On Vercel: NEXT_PUBLIC_API_URL (set in the wakeel-web project settings).
 */
const API_URL = (process.env.API_URL ?? process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000").replace(/\/$/, "");

const nextConfig: NextConfig = {
  /* config options here */
  cacheComponents: true,
  partialPrefetching: true,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },

  /**
   * Day 4: the dashboard talks to the API through ITS OWN domain.
   *
   *   browser → localhost:3000/api/auth/login → (Next.js forwards) → localhost:4000/api/auth/login
   *
   * WHY: the login cookie is then set on the dashboard's own domain
   * ("first-party"), so it can be SameSite=Lax and httpOnly, and the browser
   * sends it automatically. If the browser called the API's domain directly,
   * the cookie would be "third-party": browsers block those more and more,
   * and we'd need SameSite=None + CORS with credentials, which is weaker.
   */
  async rewrites() {
    return [{ source: "/api/:path*", destination: `${API_URL}/api/:path*` }];
  },
};

export default nextConfig;
