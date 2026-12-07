/**
 * MongoDB connection, shared by the whole API.
 *
 * Key ideas:
 *  - ONE client for the whole app. A MongoClient keeps a *pool* of open
 *    connections and reuses them. Creating a new client per request would be
 *    slow and would quickly hit Atlas's free-tier limit of 500 connections.
 *  - LAZY: we connect on first use, not at startup, so the API still starts
 *    (and /api/health can report the problem) even if the database is down.
 *  - On Vercel, a serverless function stays "warm" between requests for a
 *    while; because the promise lives at module level, warm requests reuse the
 *    same connection instead of reconnecting every time.
 */
import { MongoClient, type Db } from "mongodb";
import type { DbStatus } from "@wakeel/shared";
import { env } from "../config/env.js";
import { AppError } from "../lib/errors.js";

let clientPromise: Promise<MongoClient> | null = null;

function getClient(): Promise<MongoClient> | null {
  if (!env.MONGODB_URI) return null;
  clientPromise ??= new MongoClient(env.MONGODB_URI, {
    serverSelectionTimeoutMS: 5_000, // give up after 5 s instead of hanging
    maxPoolSize: 10,
  })
    .connect()
    .catch((err) => {
      clientPromise = null; // forget the failed attempt so the next call retries
      throw err;
    });
  return clientPromise;
}

/** Use this in routes/services from Day 4 on: `const db = await getDb()`. */
export async function getDb(): Promise<Db> {
  const client = getClient();
  // 503 = "service unavailable": a clear answer instead of a crash (e.g. on Vercel until Day 12).
  if (!client) throw new AppError(503, "db_not_configured", "The database is not configured on this server");
  return (await client).db(env.MONGODB_DB);
}

/** For /api/health: is the database reachable, and how fast? */
export async function pingDb(): Promise<{ status: DbStatus; latencyMs?: number }> {
  const client = getClient();
  if (!client) return { status: "not_configured" };
  const started = Date.now();
  try {
    await (await client).db(env.MONGODB_DB).command({ ping: 1 });
    return { status: "connected", latencyMs: Date.now() - started };
  } catch {
    return { status: "error" };
  }
}
