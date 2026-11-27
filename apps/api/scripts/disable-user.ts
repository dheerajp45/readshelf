/**
 * Disable an account (repeat infringer, D068 / D097).
 *
 *   npm run admin:disable-user -w api -- --user <userId or email> --reason "3 valid complaints" [--by name] [--yes]
 *
 * Sets disabledAt + reason, deletes every session (signed out on all devices), keeps the data,
 * and writes a ModerationAction record. Login is refused afterwards (ACCOUNT_DISABLED).
 */
import { prisma } from "../src/db.js";
import { confirm, performer, readArgs, required } from "./lib.js";

const USAGE = 'npm run admin:disable-user -w api -- --user <id|email> --reason "..." [--yes]';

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
if (user.disabledAt) {
  console.log(`${user.email} is already disabled (since ${user.disabledAt.toISOString()}).`);
  process.exit(0);
}

const removedBooks = await prisma.moderationAction.count({
  where: { targetUserId: user.id, action: "book_removed" },
});

await confirm(
  [
    `Disable ${user.email} (${user.id})`,
    `Reason: ${reason}`,
    `Removed books on record: ${removedBooks}`,
    "They will be signed out everywhere and unable to sign in. Their data is kept.",
  ].join("\n"),
  args.yes === true,
);

await prisma.$transaction([
  prisma.user.update({ where: { id: user.id }, data: { disabledAt: new Date(), disabledReason: reason } }),
  prisma.session.deleteMany({ where: { userId: user.id } }),
  prisma.moderationAction.create({
    data: { action: "user_disabled", targetUserId: user.id, reason, performedBy: performer(args) },
  }),
]);

console.log("Disabled and signed out of all devices.");
await prisma.$disconnect();
