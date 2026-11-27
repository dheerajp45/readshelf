/**
 * Re-enable an account disabled by mistake (D097).
 *
 *   npm run admin:enable-user -w api -- --user <userId or email> --reason "Complaint withdrawn" [--by name] [--yes]
 */
import { prisma } from "../src/db.js";
import { confirm, performer, readArgs, required } from "./lib.js";

const USAGE = 'npm run admin:enable-user -w api -- --user <id|email> --reason "..." [--yes]';

const args = readArgs({ user: { type: "string" }, reason: { type: "string" } });
const target = required(args, "user", USAGE);
const reason = required(args, "reason", USAGE);

const user = await prisma.user.findFirst({
  where: target.includes("@") ? { email: target.toLowerCase() } : { id: target },
  select: { id: true, email: true, disabledAt: true },
});
if (!user) {
  console.error(`No user matching ${target}.`);
  process.exit(1);
}
if (!user.disabledAt) {
  console.log(`${user.email} is not disabled.`);
  process.exit(0);
}

await confirm(`Re-enable ${user.email} (${user.id})\nReason: ${reason}`, args.yes === true);

await prisma.$transaction([
  prisma.user.update({ where: { id: user.id }, data: { disabledAt: null, disabledReason: null } }),
  prisma.moderationAction.create({
    data: { action: "user_enabled", targetUserId: user.id, reason, performedBy: performer(args) },
  }),
]);

console.log("Re-enabled. They can sign in again.");
await prisma.$disconnect();
