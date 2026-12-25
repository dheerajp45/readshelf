import { Router } from "express";
import { z } from "zod";
import { currentUser, requireSession } from "../middleware/session.js";
import { pullSync } from "../services/sync.js";

export const syncRouter = Router();
syncRouter.use(requireSession);

/** GET /sync?since=N — pull synced rows with syncVersion > N (D082). */
syncRouter.get("/", async (req, res) => {
  const user = currentUser(req);
  const since = z.coerce.number().int().nonnegative().max(2_147_483_647).default(0).parse(req.query.since ?? 0);
  const payload = await pullSync(user.id, since);
  res.json(payload);
});
