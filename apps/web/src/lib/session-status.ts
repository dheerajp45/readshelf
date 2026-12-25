/** What the session check tells us. Only a clear answer from the server means "signed out" (F5). */
export type SessionStatus = "loading" | "signed-in" | "signed-out" | "unreachable";

export function sessionStatus({
  data,
  error,
  isPending,
}: {
  data: unknown;
  error: { status?: number } | null;
  isPending: boolean;
}): SessionStatus {
  if (data) {
    return "signed-in";
  }
  if (error) {
    return error.status === 401 ? "signed-out" : "unreachable";
  }
  return isPending ? "loading" : "signed-out";
}

/** 5xx = our server is asleep or failing. Anything else = the browser can't get through. */
export function outageKind(error: { status?: number } | null): "waking" | "unreachable" {
  return (error?.status ?? 0) >= 500 ? "waking" : "unreachable";
}

const RETRY_SECONDS = [2, 3, 5, 8, 10];

export function sessionRetryDelay(attempt: number): number {
  return RETRY_SECONDS[Math.min(attempt, RETRY_SECONDS.length - 1)] * 1000;
}
