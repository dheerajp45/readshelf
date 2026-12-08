import { Router } from "express";
import { z } from "zod";
import { prisma } from "../db.js";
import { AppError } from "../errors.js";
import { mutationLimiter } from "../middleware/rate-limit.js";
import { currentUser, requireSession } from "../middleware/session.js";
import {
  clampDeviceLabel,
  defaultDeviceLabel,
  deviceSelect,
  registerDevice,
} from "../services/devices.js";

export const devicesRouter = Router();
devicesRouter.use(requireSession);

const uuid = z.string().uuid();

devicesRouter.get("/", async (req, res) => {
  const user = currentUser(req);
  const devices = await prisma.device.findMany({
    where: { userId: user.id, revokedAt: null },
    orderBy: { lastSeenAt: "desc" },
    select: deviceSelect,
  });
  res.json({ devices });
});

/** Register or refresh this browser as a device (D048). */
devicesRouter.post("/", mutationLimiter, async (req, res) => {
  const user = currentUser(req);
  const body = z
    .object({
      id: uuid.optional(),
      label: z.string().max(60).optional(),
    })
    .parse(req.body ?? {});

  const device = await registerDevice({
    userId: user.id,
    deviceId: body.id,
    label: body.label,
    userAgent: req.get("user-agent") ?? undefined,
  });
  res.status(body.id && device.id === body.id ? 200 : 201).json({ device });
});

devicesRouter.patch("/:id", mutationLimiter, async (req, res) => {
  const user = currentUser(req);
  const id = uuid.parse(req.params.id);
  const body = z.object({ label: z.string().trim().min(1).max(60) }).parse(req.body);

  const existing = await prisma.device.findFirst({
    where: { id, userId: user.id, revokedAt: null },
  });
  if (!existing) {throw new AppError(404, "DEVICE_NOT_FOUND", "Device not found.");}

  const device = await prisma.device.update({
    where: { id },
    data: {
      label: clampDeviceLabel(body.label, defaultDeviceLabel(req.get("user-agent") ?? undefined)),
    },
    select: deviceSelect,
  });
  res.json({ device });
});

devicesRouter.delete("/:id", mutationLimiter, async (req, res) => {
  const user = currentUser(req);
  const id = uuid.parse(req.params.id);

  const existing = await prisma.device.findFirst({
    where: { id, userId: user.id, revokedAt: null },
  });
  if (!existing) {throw new AppError(404, "DEVICE_NOT_FOUND", "Device not found.");}

  await prisma.device.update({
    where: { id },
    data: { revokedAt: new Date() },
  });
  res.status(204).send();
});
