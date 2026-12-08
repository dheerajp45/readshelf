import cloudflare from "@cloudflare/oxlint-config";
import { defineConfig } from "oxlint";

export default defineConfig({
  extends: [cloudflare],
  env: cloudflare.env,
  ignorePatterns: [
    ...cloudflare.ignorePatterns,
    "**/dist/**",
    "**/coverage/**",
    "**/src/generated/**",
    "**/.next/**",
    "**/out/**",
    "**/build/**",
    "**/next-env.d.ts",
  ],
  options: {
    // Leftover eslint-disable-next-line comments for Express namespace augmentation.
    reportUnusedDisableDirectives: "off",
  },
  rules: {
    // Carry forward from apps/api ESLint: allow unused args prefixed with `_`.
    "no-unused-vars": [
      "error",
      {
        argsIgnorePattern: "^_",
        varsIgnorePattern: "^_",
        caughtErrorsIgnorePattern: "^_",
      },
    ],

    // Remaining disables from @cloudflare/oxlint-config migration.
    // DOM/epub.js boundary code needs instanceof HTMLElement/Document/Error checks.
    "@nkzw/no-instanceof": "off",
    // React event handlers and form actions are async; void-return attribute checks are too noisy here.
    "@typescript-eslint/no-misused-promises": "off",
    // HeadersInit and similar Web API spreads are intentional at the fetch boundary.
    "@typescript-eslint/no-misused-spread": "off",
    // shadcn/ui components use `import * as React` / `import * as *Primitive`.
    "import/no-namespace": "off",
    "import-x/no-namespace": "off",
    // Conditional option spreads are idiomatic in our API client and React props.
    "quality/no-conditional-empty-object-spread": "off",
    // Literal widening at serializer boundaries is intentional for Zod/JSON payloads.
    "quality/no-known-value-widening": "off",
    // Options-object parameters stay for multi-arg helpers; refactor is a larger style change.
    "quality/no-object-parameters": "off",
    // epub.js theme/open helpers return loosely typed library values at the FFI boundary.
    "quality/no-unknown-returns": "off",
    // Index signatures remain for spine maps and dynamic EPUB metadata bags.
    "quality/no-unsafe-dictionary-type": "off",
    // A few DOM/query lookups still use definite assignment; migrate to narrowing later.
    "typescript/no-non-null-assertion": "off",
    // Some assertions document intent at loosely typed library edges; clean up with typings later.
    "typescript/no-unnecessary-type-assertion": "off",
    // epub.js/pdfjs callbacks still pass any-typed values; needs wrapper types first.
    "typescript/no-unsafe-argument": "off",
    // XML/epub.js/pdfjs parsing assigns any-typed library values; needs typed adapters first.
    "typescript/no-unsafe-assignment": "off",
    // Dynamic EPUB/PDF library objects are still any-shaped at the reader boundary.
    "typescript/no-unsafe-member-access": "off",
    // Narrowing assertions against epub.js/pdfjs and fetch JSON remain until adapters exist.
    "typescript/no-unsafe-type-assertion": "off",
    // Existing catch (error) handlers are typed as any-compatible; convert in a focused pass later.
    "typescript/use-unknown-in-catch-callback-variable": "off",
    // Nested helpers close over component/state; hoisting would force awkward prop drilling.
    "unicorn/consistent-function-scoping": "off",
  },
  overrides: [
    {
      // Intentional server/CLI logging (startup, jobs, admin scripts, SMTP fallback).
      files: [
        "apps/api/scripts/**",
        "apps/api/src/index.ts",
        "apps/api/src/jobs/**",
        "apps/api/src/email.ts",
        "apps/api/src/env.ts",
        "apps/api/src/auth.ts",
        "apps/api/src/errors.ts",
        "apps/api/src/middleware/idempotency.ts",
        "apps/api/src/services/books.ts",
      ],
      rules: {
        "no-console": "off",
      },
    },
  ],
});
