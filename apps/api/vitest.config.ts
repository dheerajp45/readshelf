import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    include: ["tests/**/*.test.ts"],
    environment: "node",
    // Loading the whole app for the database tests takes longer than the 10 s default
    hookTimeout: 60_000,
  },
});
