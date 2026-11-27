/** Why a file was rejected at finalize. Mapped to API error codes in the books route (D028, D034, D035). */
export type ExtractFailureReason =
  | "UNSUPPORTED_FORMAT" // not really a PDF/EPUB (magic bytes don't match)
  | "FILE_ENCRYPTED" // password-protected PDF or DRM-locked EPUB (D035)
  | "FILE_UNREADABLE" // corrupt / can't find pages or text (D034)
  | "FILE_TOO_COMPLEX"; // zip bomb guard, absurd page counts, …

export class ExtractError extends Error {
  constructor(
    public readonly reason: ExtractFailureReason,
    message: string,
  ) {
    super(message);
    this.name = "ExtractError";
  }
}
