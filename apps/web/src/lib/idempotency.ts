/** Client Idempotency-Key helper (D045). One key per user-intent action. */
export function newIdempotencyKey(): string {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) {
    return crypto.randomUUID();
  }
  return `k-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

/** Waits while the first request with the same key is still running on the server. */
const IN_PROGRESS_DELAYS_MS = [400, 800, 1500, 3000, 5000];

function errorField(error: unknown, field: "status" | "code"): unknown {
  return error && typeof error === "object" ? (error as Record<string, unknown>)[field] : undefined;
}

/** The server answered and refused, so the next try is a new request. */
function isFinalRefusal(error: unknown): boolean {
  const status = errorField(error, "status");
  return (
    typeof status === "number" &&
    status >= 400 &&
    status < 500 &&
    ![401, 408, 429].includes(status) &&
    errorField(error, "code") !== "IDEMPOTENCY_IN_PROGRESS"
  );
}

/**
 * Keeps one key per submitted content, so a retry after a failure or timeout can't save twice.
 * Changed content gets its own key.
 */
export class SubmissionKeys {
  private readonly keys: Map<string, string>;

  constructor(entries: Array<[string, string]> = []) {
    this.keys = new Map(entries);
  }

  /** Unfinished keys, to keep next to a saved draft. */
  entries(): Array<[string, string]> {
    return [...this.keys];
  }

  async send<T>(content: unknown, request: (key: string) => Promise<T>): Promise<T> {
    const id = JSON.stringify(content);
    const key = this.keys.get(id) ?? newIdempotencyKey();
    this.keys.set(id, key);
    for (let attempt = 0; ; attempt++) {
      try {
        const result = await request(key);
        this.keys.delete(id);
        return result;
      } catch (error) {
        const wait = IN_PROGRESS_DELAYS_MS[attempt];
        if (errorField(error, "code") === "IDEMPOTENCY_IN_PROGRESS" && wait !== undefined) {
          await new Promise((resolve) => {
            setTimeout(resolve, wait);
          });
          continue;
        }
        if (isFinalRefusal(error)) {
          this.keys.delete(id);
        }
        throw error;
      }
    }
  }
}
