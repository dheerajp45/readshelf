import { Router } from "express";
import { z } from "zod";
import { prisma } from "../../db.js";
import { idempotencyKeyOf, withIdempotency } from "../../middleware/idempotency.js";
import { mutationLimiter } from "../../middleware/rate-limit.js";
import { currentUser } from "../../middleware/session.js";
import { touchDevice } from "../../services/devices.js";
import {
  checkpointReadingSession,
  endReadingSession,
  startReadingSession,
} from "../../services/reading-sessions.js";
import { findOwnedBook, idParam } from "./shared.js";

export const sessionsRouter = Router();

// ---------- Reading sessions (D047 / D109) ----------

const startSessionBody = z.object({
  clientSessionKey: z.string().uuid().optional(),
});

const checkpointBody = z.object({
  sequence: z.number().int().positive(),
});

sessionsRouter.post("/:id/sessions", mutationLimiter, withIdempotency, async (req, res) => {
  const user = currentUser(req);
  const bookId = idParam(req.params.id);
  await findOwnedBook(user.id, bookId);
  const body = startSessionBody.parse(req.body ?? {});
  const deviceId = await touchDevice(user.id, req.deviceId);

  const { session, created } = await prisma.$transaction(async (tx) =>
    startReadingSession(tx, {
      userId: user.id,
      bookId,
      deviceId,
      clientSessionKey: body.clientSessionKey ?? null,
      idempotencyKey: idempotencyKeyOf(req),
    }),
  );

  res.status(created ? 201 : 200).json({ session });
});

sessionsRouter.post(
  "/:id/sessions/:sessionId/checkpoint",
  mutationLimiter,
  withIdempotency,
  async (req, res) => {
    const user = currentUser(req);
    const bookId = idParam(req.params.id);
    const sessionId = idParam(req.params.sessionId, {
      code: "SESSION_NOT_FOUND",
      message: "That reading session wasn't found or already ended.",
    });
    await findOwnedBook(user.id, bookId);
    const body = checkpointBody.parse(req.body ?? {});

    const result = await prisma.$transaction(async (tx) =>
      checkpointReadingSession(tx, {
        userId: user.id,
        bookId,
        sessionId,
        sequence: body.sequence,
      }),
    );

    res.json({
      session: result.session,
      advanced: result.advanced,
      closedForGap: result.closedForGap,
    });
  },
);

sessionsRouter.post("/:id/sessions/:sessionId/end", mutationLimiter, withIdempotency, async (req, res) => {
  const user = currentUser(req);
  const bookId = idParam(req.params.id);
  const sessionId = idParam(req.params.sessionId, {
    code: "SESSION_NOT_FOUND",
    message: "That reading session wasn't found or already ended.",
  });
  await findOwnedBook(user.id, bookId);

  const { session } = await prisma.$transaction(async (tx) =>
    endReadingSession(tx, {
      userId: user.id,
      bookId,
      sessionId,
      idempotencyKey: idempotencyKeyOf(req),
    }),
  );

  res.json({ session });
});
