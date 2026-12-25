import { Router } from "express";
import { z } from "zod";
import { prisma } from "../db.js";
import { AppError } from "../errors.js";
import { mutationLimiter } from "../middleware/rate-limit.js";
import { currentUser, requireSession } from "../middleware/session.js";
import { parseShowcaseUsername } from "../services/showcase-username.js";

export const showcaseRouter = Router();
showcaseRouter.use(requireSession);

/** GET /showcase — settings panel payload */
showcaseRouter.get("/", async (req, res) => {
  const user = currentUser(req);
  const row = await prisma.user.findUniqueOrThrow({
    where: { id: user.id },
    select: { showcaseEnabled: true, showcaseUsername: true, name: true },
  });
  const books = await prisma.book.findMany({
    where: { userId: user.id },
    orderBy: { title: "asc" },
    select: {
      id: true,
      title: true,
      author: true,
      format: true,
      showcaseVisible: true,
      progress: { select: { percentComplete: true } },
    },
  });

  res.json({
    showcase: {
      enabled: row.showcaseEnabled,
      username: row.showcaseUsername,
      displayName: row.name,
    },
    books: books.map((b) => ({
      id: b.id,
      title: b.title,
      author: b.author,
      format: b.format,
      showcaseVisible: b.showcaseVisible,
      percentComplete: b.progress?.percentComplete ?? 0,
    })),
  });
});

const patchBody = z
  .object({
    enabled: z.boolean().optional(),
    username: z.string().optional().nullable(),
  })
  .refine((v) => v.enabled !== undefined || v.username !== undefined, {
    message: "Provide enabled and/or username.",
  });

/** PATCH /showcase — enable/disable + claim username */
showcaseRouter.patch("/", mutationLimiter, async (req, res) => {
  const user = currentUser(req);
  const body = patchBody.parse(req.body);

  let username: string | null | undefined;
  if (body.username !== undefined) {
    if (body.username === null || body.username.trim() === "") {
      username = null;
    } else {
      username = parseShowcaseUsername(body.username);
      const taken = await prisma.user.findFirst({
        where: { showcaseUsername: username, NOT: { id: user.id } },
        select: { id: true },
      });
      if (taken) {
        throw new AppError(409, "USERNAME_TAKEN", "That username is already taken.");
      }
    }
  }

  const current = await prisma.user.findUniqueOrThrow({
    where: { id: user.id },
    select: { showcaseUsername: true, showcaseEnabled: true },
  });

  if (body.enabled === true) {
    if (!user.emailVerified) {
      throw new AppError(
        403,
        "EMAIL_NOT_VERIFIED",
        "Connect Google in Settings to confirm your email before sharing a public page.",
      );
    }
    const effective = username !== undefined ? username : current.showcaseUsername;
    if (!effective) {
      throw new AppError(
        400,
        "USERNAME_REQUIRED",
        "Choose a username before turning the showcase on.",
      );
    }
  }

  const willBeEnabled = body.enabled ?? current.showcaseEnabled;
  if (willBeEnabled && username === null) {
    throw new AppError(
      400,
      "USERNAME_REQUIRED",
      "Turn the showcase off before clearing your username.",
    );
  }

  try {
    const row = await prisma.user.update({
      where: { id: user.id },
      data: {
        ...(body.enabled !== undefined ? { showcaseEnabled: body.enabled } : {}),
        ...(username !== undefined ? { showcaseUsername: username } : {}),
      },
      select: { showcaseEnabled: true, showcaseUsername: true, name: true },
    });
    res.json({
      showcase: {
        enabled: row.showcaseEnabled,
        username: row.showcaseUsername,
        displayName: row.name,
      },
    });
  } catch (error) {
    // Unique race
    if (error && typeof error === "object" && "code" in error && (error as { code: string }).code === "P2002") {
      throw new AppError(409, "USERNAME_TAKEN", "That username is already taken.");
    }
    throw error;
  }
});
