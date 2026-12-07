/**
 * /api/team — the people in YOUR business. This is the first "tenant data",
 * and the pattern here is the one every later feature copies (documents,
 * bookings, invoices...):
 *
 *   1. requireAuth gives us req.auth.businessId (from the session).
 *   2. EVERY query includes { businessId } — read, update, delete, all of them.
 *   3. Asking for another business's record by ID returns 404, not 403:
 *      we don't even confirm that it exists.
 *
 *   GET  /api/team       list members           any role
 *   GET  /api/team/:id   one member             any role
 *   POST /api/team       add a member           owner only
 */
import { Router } from "express";
import { MongoServerError, ObjectId } from "mongodb";
import { addMemberSchema, type AddMemberInput, type PublicUser } from "@wakeel/shared";
import { collections, type UserDoc } from "../db/collections.js";
import { AppError, notFound } from "../lib/errors.js";
import { toPublicUser } from "../lib/present.js";
import { authOf, requireAuth, requireRole, sameOrigin } from "../middleware/auth.js";
import { validate } from "../middleware/validate.js";
import { hashPassword } from "../services/auth.js";

export const teamRouter = Router();

// Applies to every route below, in this order.
teamRouter.use(sameOrigin, requireAuth);

teamRouter.get("/", async (req, res) => {
  const { businessId } = authOf(req);
  const { users } = await collections();
  const members = await users
    .find({ businessId }) // ← the tenant filter
    .sort({ createdAt: 1 })
    .limit(200)
    .toArray();
  res.json({ members: members.map(toPublicUser) satisfies PublicUser[] });
});

teamRouter.get("/:id", async (req, res) => {
  const { businessId } = authOf(req);
  const id = String(req.params.id);
  if (!ObjectId.isValid(id)) throw notFound("Member");
  const { users } = await collections();
  // _id AND businessId: knowing another business's user ID is not enough.
  const member = await users.findOne({ _id: new ObjectId(id), businessId });
  if (!member) throw notFound("Member");
  res.json({ member: toPublicUser(member) });
});

teamRouter.post("/", requireRole("owner"), validate(addMemberSchema), async (req, res) => {
  const { businessId } = authOf(req);
  const input = req.body as AddMemberInput;
  const { users } = await collections();

  const member: UserDoc = {
    _id: new ObjectId(),
    businessId, // ← always the CALLER's business; the body can't choose another one
    name: input.name,
    email: input.email,
    passwordHash: await hashPassword(input.password),
    role: input.role,
    createdAt: new Date(),
  };
  try {
    await users.insertOne(member);
  } catch (err) {
    if (err instanceof MongoServerError && err.code === 11000) {
      throw new AppError(409, "email_taken", "An account with this email already exists");
    }
    throw err;
  }
  res.status(201).json({ member: toPublicUser(member) });
});
