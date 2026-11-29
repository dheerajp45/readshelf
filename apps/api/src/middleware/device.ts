import type { RequestHandler } from "express";
import { z } from "zod";

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace -- Express Request augmentation
  namespace Express {
    interface Request {
      deviceId?: string | null;
    }
  }
}

const uuid = z.string().uuid();

/** Optional X-Device-Id on mutating/sync requests (D048 / D092). */
export const readDeviceHeader: RequestHandler = (req, _res, next) => {
  const raw = req.get("x-device-id");
  if (!raw) {
    req.deviceId = null;
    return next();
  }
  const parsed = uuid.safeParse(raw);
  req.deviceId = parsed.success ? parsed.data : null;
  next();
};
