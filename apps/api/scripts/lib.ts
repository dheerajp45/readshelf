import { createInterface } from "node:readline/promises";
import { parseArgs } from "node:util";
import os from "node:os";

/**
 * Shared helpers for owner-only moderation scripts (D097).
 * These run from a terminal with the API .env loaded. Only the human runs them against production.
 */
export function readArgs(options: Record<string, { type: "string" | "boolean"; short?: string }>) {
  const { values } = parseArgs({
    options: { ...options, yes: { type: "boolean", short: "y" }, by: { type: "string" } },
    allowPositionals: false,
  });
  return values as Record<string, string | boolean | undefined>;
}

export function required(values: Record<string, unknown>, name: string, usage: string): string {
  const value = values[name];
  if (typeof value !== "string" || value.trim() === "") {
    console.error(`Missing --${name}\n\nUsage: ${usage}`);
    process.exit(2);
  }
  return value.trim();
}

/** Who ran it — recorded on the ModerationAction row. */
export function performer(values: Record<string, unknown>): string {
  return typeof values.by === "string" && values.by.trim() ? values.by.trim() : `owner@${os.hostname()}`;
}

export async function confirm(summary: string, skip: boolean): Promise<void> {
  console.log(`\n${summary}\n`);
  if (skip) {return;}
  const rl = createInterface({ input: process.stdin, output: process.stdout });
  const answer = await rl.question('Type "yes" to continue: ');
  rl.close();
  if (answer.trim().toLowerCase() !== "yes") {
    console.log("Cancelled. Nothing changed.");
    process.exit(0);
  }
}
