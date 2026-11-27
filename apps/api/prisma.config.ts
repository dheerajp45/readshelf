import "./src/load-env.js";
import { defineConfig } from "prisma/config";

// Prisma CLI config (Prisma 7). Env comes from apps/api/.env and the repo-root .env(.local) that
// `neon deploy` writes (see src/load-env.ts). Migrations use the direct (non-pooled) Neon URL (D099).
// process.env (not env()) so `prisma generate` works before any .env exists.
export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: {
    path: "prisma/migrations",
  },
  datasource: {
    url: process.env.DIRECT_URL ?? process.env.DATABASE_URL ?? "",
  },
});
