/**
 * URL id → MongoDB ObjectId, shared by every route with an /:id.
 * A malformed id can't exist, so "not found" is the honest answer (404),
 * not a 500 from MongoDB.
 */
import { ObjectId } from "mongodb";
import { notFound } from "./errors.js";

export function idParam(raw: unknown, what: string): ObjectId {
  const id = String(raw);
  if (!ObjectId.isValid(id)) throw notFound(what);
  return new ObjectId(id);
}
