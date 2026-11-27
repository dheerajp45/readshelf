/**
 * Takedown: remove one book after a valid complaint (D068, D097).
 *
 *   npm run admin:remove-book -w api -- --book <bookId> --reason "Valid DMCA notice" [--complaint REF-12] [--by name] [--yes]
 *
 * Runs the normal delete-book flow (DB cascade + storage object) and writes a ModerationAction record.
 */
import { prisma } from "../src/db.js";
import { deleteBook } from "../src/services/books.js";
import { confirm, performer, readArgs, required } from "./lib.js";

const USAGE = 'npm run admin:remove-book -w api -- --book <bookId> --reason "..." [--complaint REF] [--yes]';

const args = readArgs({
  book: { type: "string" },
  reason: { type: "string" },
  complaint: { type: "string" },
});
const bookId = required(args, "book", USAGE);
const reason = required(args, "reason", USAGE);

const book = await prisma.book.findUnique({
  where: { id: bookId },
  select: { id: true, title: true, userId: true, user: { select: { email: true } } },
});
if (!book) {
  console.error(`No book with id ${bookId}.`);
  process.exit(1);
}

const previous = await prisma.moderationAction.count({
  where: { targetUserId: book.userId, action: "book_removed" },
});

await confirm(
  [
    `Remove book "${book.title}" (${book.id})`,
    `Owner: ${book.user.email} (${book.userId})`,
    `Reason: ${reason}`,
    `This owner already has ${previous} removed book(s) on record.`,
  ].join("\n"),
  args.yes === true,
);

await deleteBook(book.userId, book.id);
await prisma.moderationAction.create({
  data: {
    action: "book_removed",
    targetUserId: book.userId,
    targetBookId: book.id,
    bookTitle: book.title,
    reason,
    complaintRef: typeof args.complaint === "string" ? args.complaint : null,
    performedBy: performer(args),
  },
});

console.log(`Removed. Valid complaints on record for this owner: ${previous + 1}.`);
console.log("Remember to notify the owner when appropriate (D068).");
await prisma.$disconnect();
