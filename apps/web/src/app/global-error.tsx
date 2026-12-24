"use client";

import { useEffect } from "react";

const GLOBAL_ERROR_CSS = `
  :root {
    color-scheme: light;
    --ge-bg: #f6f6f3;
    --ge-surface: #ffffff;
    --ge-muted: #eeeeea;
    --ge-border: #e4e4df;
    --ge-border-strong: #cfcfc8;
    --ge-fg: #17171a;
    --ge-fg-muted: #696970;
    --ge-accent: #3451d1;
    --ge-accent-hover: #2a43b5;
    --ge-on-accent: #ffffff;
    --ge-focus: rgba(52, 81, 209, 0.35);
    --ge-shadow: 0 1px 2px rgba(23, 23, 26, 0.04);
  }

  @media (prefers-color-scheme: dark) {
    :root:not([data-theme="light"]) {
      color-scheme: dark;
      --ge-bg: #0b0b0d;
      --ge-surface: #141417;
      --ge-muted: #1c1c20;
      --ge-border: #2a2a30;
      --ge-border-strong: #3a3a42;
      --ge-fg: #f3f3f5;
      --ge-fg-muted: #a3a3ad;
      --ge-accent: #8fa3ff;
      --ge-accent-hover: #a9b9ff;
      --ge-on-accent: #0b0b0d;
      --ge-focus: rgba(143, 163, 255, 0.45);
      --ge-shadow: 0 1px 2px rgba(0, 0, 0, 0.25);
    }
  }

  :root[data-theme="dark"] {
    color-scheme: dark;
    --ge-bg: #0b0b0d;
    --ge-surface: #141417;
    --ge-muted: #1c1c20;
    --ge-border: #2a2a30;
    --ge-border-strong: #3a3a42;
    --ge-fg: #f3f3f5;
    --ge-fg-muted: #a3a3ad;
    --ge-accent: #8fa3ff;
    --ge-accent-hover: #a9b9ff;
    --ge-on-accent: #0b0b0d;
    --ge-focus: rgba(143, 163, 255, 0.45);
    --ge-shadow: 0 1px 2px rgba(0, 0, 0, 0.25);
  }

  * {
    box-sizing: border-box;
  }

  body {
    margin: 0;
    min-height: 100dvh;
    display: flex;
    flex-direction: column;
    background: var(--ge-bg);
    color: var(--ge-fg);
    font-family: Geist, ui-sans-serif, system-ui, -apple-system, sans-serif;
    -webkit-font-smoothing: antialiased;
  }

  .ge-header {
    height: 56px;
    flex-shrink: 0;
    border-bottom: 1px solid var(--ge-border);
    background: var(--ge-surface);
  }

  .ge-header-inner {
    height: 100%;
    max-width: 1280px;
    margin: 0 auto;
    padding: 0 16px;
    display: flex;
    align-items: center;
  }

  @media (min-width: 640px) {
    .ge-header-inner {
      padding: 0 24px;
    }
  }

  .ge-brand {
    display: inline-flex;
    align-items: center;
    gap: 10px;
    color: var(--ge-fg);
    text-decoration: none;
    font-size: 15px;
    font-weight: 600;
    letter-spacing: -0.01em;
    border-radius: 7px;
  }

  .ge-brand-mark {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 28px;
    height: 28px;
    border-radius: 7px;
    background: var(--ge-accent);
    color: var(--ge-on-accent);
  }

  .ge-main {
    flex: 1;
    display: flex;
    align-items: center;
    justify-content: center;
    padding: 48px 16px;
  }

  .ge-panel {
    width: 100%;
    max-width: 480px;
    display: flex;
    flex-direction: column;
    align-items: center;
    text-align: center;
    text-wrap: balance;
  }

  .ge-icon {
    width: 44px;
    height: 44px;
    border-radius: 999px;
    background: var(--ge-muted);
    color: var(--ge-fg-muted);
    display: inline-flex;
    align-items: center;
    justify-content: center;
  }

  .ge-title {
    margin: 16px 0 0;
    font-size: 18px;
    font-weight: 600;
    line-height: 1.3;
    letter-spacing: -0.01em;
    color: var(--ge-fg);
  }

  .ge-body {
    margin: 6px 0 0;
    max-width: 40ch;
    font-size: 14px;
    line-height: 1.55;
    color: var(--ge-fg-muted);
  }

  .ge-actions {
    margin-top: 20px;
    display: flex;
    flex-wrap: wrap;
    justify-content: center;
    gap: 8px;
  }

  .ge-btn {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 8px;
    height: 36px;
    padding: 0 14px;
    border-radius: 7px;
    font-family: inherit;
    font-size: 14px;
    font-weight: 500;
    text-decoration: none;
    cursor: pointer;
    border: 1px solid transparent;
    transition: background-color 150ms ease, color 150ms ease;
  }

  .ge-btn:focus-visible,
  .ge-brand:focus-visible {
    outline: none;
    box-shadow: 0 0 0 3px var(--ge-focus);
  }

  .ge-btn-primary {
    background: var(--ge-accent);
    color: var(--ge-on-accent);
  }

  .ge-btn-primary:hover {
    background: var(--ge-accent-hover);
  }

  .ge-btn-outline {
    background: var(--ge-surface);
    color: var(--ge-fg);
    border-color: var(--ge-border-strong);
    box-shadow: var(--ge-shadow);
  }

  .ge-btn-outline:hover {
    background: var(--ge-muted);
  }

  @media (prefers-reduced-motion: reduce) {
    .ge-btn {
      transition: none;
    }
  }
`;

export default function GlobalError({
  retry,
}: {
  error: unknown;
  retry: () => void;
}) {
  useEffect(() => {
    try {
      const saved = window.localStorage.getItem("theme");
      if (saved === "dark" || saved === "light") {
        document.documentElement.dataset.theme = saved;
      }
    } catch {
      // Ignore storage access failures; CSS falls back to prefers-color-scheme.
    }
  }, []);

  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <title>Error · Readshelf</title>
        <style>{GLOBAL_ERROR_CSS}</style>
      </head>
      <body>
        <header className="ge-header">
          <div className="ge-header-inner">
            <a href="/" className="ge-brand">
              <span className="ge-brand-mark" aria-hidden="true">
                <svg
                  width="16"
                  height="16"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.75"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <rect width="8" height="18" x="3" y="3" rx="1" />
                  <path d="M7 3v18" />
                  <path d="M20.4 18.9c.2.5-.1 1.1-.6 1.3l-1.9.7c-.5.2-1.1-.1-1.3-.6L11.1 5.1c-.2-.5.1-1.1.6-1.3l1.9-.7c.5-.2 1.1.1 1.3.6Z" />
                </svg>
              </span>
              Readshelf
            </a>
          </div>
        </header>

        <main className="ge-main">
          <div role="alert" className="ge-panel">
            <span className="ge-icon" aria-hidden="true">
              <svg
                width="20"
                height="20"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.75"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <circle cx="12" cy="12" r="10" />
                <line x1="12" x2="12" y1="8" y2="12" />
                <line x1="12" x2="12.01" y1="16" y2="16" />
              </svg>
            </span>
            <h1 className="ge-title">This page didn&apos;t load</h1>
            <p className="ge-body">Something went wrong on our side. Try again in a moment.</p>
            <div className="ge-actions">
              <button type="button" className="ge-btn ge-btn-primary" onClick={() => retry()}>
                <svg
                  width="16"
                  height="16"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.75"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <path d="M3 12a9 9 0 0 1 9-9 9.75 9.75 0 0 1 6.74 2.74L21 8" />
                  <path d="M21 3v5h-5" />
                  <path d="M21 12a9 9 0 0 1-9 9 9.75 9.75 0 0 1-6.74-2.74L3 16" />
                  <path d="M8 16H3v5" />
                </svg>
                Try again
              </button>
              <a href="/library" className="ge-btn ge-btn-outline">
                Go to your library
              </a>
            </div>
          </div>
        </main>
      </body>
    </html>
  );
}
