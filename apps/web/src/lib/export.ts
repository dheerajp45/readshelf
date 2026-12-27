import { ApiError, defaultMessage } from "@/lib/api";
import { copyText } from "@/lib/copy-text";

/** Highlights and notes as a file the server builds (D124). */
export type ExportFormat = "md" | "csv";

const unreachable = () =>
  new ApiError(0, "NETWORK_ERROR", "Can't reach the server. Check your connection and try again.");

/** `bookId` null means every book. */
export async function fetchExport(
  bookId: string | null,
  format: ExportFormat,
): Promise<{ file: Blob; fileName: string }> {
  const path = bookId ? `/books/${bookId}/export` : "/export";
  let response: Response;
  let file: Blob;
  try {
    response = await fetch(`/api/v1${path}?format=${format}`, { credentials: "same-origin" });
    file = await response.blob();
  } catch {
    throw unreachable();
  }
  if (!response.ok) {
    const data = await file
      .text()
      .then((text) => JSON.parse(text) as { error?: { code?: string; message?: string } })
      .catch(() => null);
    throw new ApiError(
      response.status,
      data?.error?.code ?? `HTTP_${response.status}`,
      data?.error?.message ?? defaultMessage(response.status),
    );
  }
  const fileName = /filename="([^"]+)"/.exec(
    response.headers.get("content-disposition") ?? "",
  )?.[1];
  return { file, fileName: fileName ?? `readshelf-highlights.${format}` };
}

export function saveFile(file: Blob, fileName: string): void {
  const url = URL.createObjectURL(file);
  const link = document.createElement("a");
  link.href = url;
  link.download = fileName;
  document.body.append(link);
  link.click();
  link.remove();
  // Some browsers read the file after the click returns
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

/**
 * Call this straight from the tap: Safari only allows a copy started there, so the text is handed
 * over as a promise while it is still loading.
 */
export async function copyWhenReady(text: Promise<string>): Promise<void> {
  if (typeof ClipboardItem === "function" && navigator.clipboard?.write) {
    try {
      const blob = text.then((value) => new Blob([value], { type: "text/plain" }));
      await navigator.clipboard.write([new ClipboardItem({ "text/plain": blob })]);
      return;
    } catch {
      // Fall through: a failed download shows its own message below
    }
  }
  if (!(await copyText(await text))) {
    throw new Error("This browser didn't allow copying. Choose a download instead.");
  }
}
