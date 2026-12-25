import { Router } from "express";
import { requireSession } from "../../middleware/session.js";
import { coversRouter } from "./covers.js";
import { libraryRouter } from "./library.js";
import { offlineLogsRouter } from "./offline-logs.js";
import { progressRouter } from "./progress.js";
import { sessionsRouter } from "./sessions.js";
import { uploadsRouter } from "./uploads.js";

/** Everything under /api/v1/books. */
export const booksRouter = Router();
booksRouter.use(requireSession);
booksRouter.use(
  uploadsRouter,
  libraryRouter,
  coversRouter,
  progressRouter,
  offlineLogsRouter,
  sessionsRouter,
);
