/**
 * The same values as in ../limits.ts, kept apart because that file now loads zod (about 200 ms of
 * CPU) and the worker starts fresh for every book. tests/extract-run.test.ts checks they match.
 */
export const MAX_COVER_BYTES = 2 * 1024 * 1024;
export const MAX_COVER_UNPACK_RATIO = 4;
