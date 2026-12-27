function hasUnsafeAuthPathChars(value: string): boolean {
  // Control characters and backslashes can be normalized into an external URL.
  for (const char of value) {
    const code = char.charCodeAt(0);
    if (char === "\\" || code <= 0x1f || code === 0x7f) {
      return true;
    }
  }
  return false;
}

/** Only internal app destinations are accepted after OAuth. */
export function safeAuthNext(value: string | null): string {
  if (!value || !value.startsWith("/") || value.startsWith("//") || hasUnsafeAuthPathChars(value)) {
    return "/home";
  }
  const url = new URL(value, "https://readshelf.invalid");
  if (
    url.origin !== "https://readshelf.invalid" ||
    !/^\/(home|library|highlights|analytics|settings|read)(\/|$)/.test(url.pathname)
  ) {
    return "/home";
  }
  return `${url.pathname}${url.search}${url.hash}`;
}
