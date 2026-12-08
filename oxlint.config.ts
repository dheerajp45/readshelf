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
    // Temporary for migration baseline — leftover eslint-disable comments.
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

    // Temporary disables for a passing @cloudflare/oxlint-config baseline.
    // Re-enable one rule per subsequent commit (migrate-oxlint-config skill).
    curly: "off",
    eqeqeq: "off",
    "no-console": "off",
    "no-promise-executor-return": "off",
    "no-useless-assignment": "off",
    "@nkzw/no-instanceof": "off",
    "@typescript-eslint/array-type": "off",
    "@typescript-eslint/no-misused-promises": "off",
    "@typescript-eslint/no-misused-spread": "off",
    "import/consistent-type-specifier-style": "off",
    "import/no-namespace": "off",
    "import-x/no-namespace": "off",
    "quality/no-conditional-empty-object-spread": "off",
    "quality/no-known-value-widening": "off",
    "quality/no-object-parameters": "off",
    "quality/no-unknown-returns": "off",
    "quality/no-unsafe-dictionary-type": "off",
    "typescript/no-non-null-assertion": "off",
    "typescript/no-unnecessary-type-assertion": "off",
    "typescript/no-unsafe-argument": "off",
    "typescript/no-unsafe-assignment": "off",
    "typescript/no-unsafe-member-access": "off",
    "typescript/no-unsafe-type-assertion": "off",
    "typescript/use-unknown-in-catch-callback-variable": "off",
    "unicorn/catch-error-name": "off",
    "unicorn/consistent-function-scoping": "off",
    "unicorn/numeric-separators-style": "off",
    "unicorn/prefer-dom-node-append": "off",
    "unicorn/prefer-import-meta-properties": "off",
    "unicorn/prefer-number-properties": "off",
    "unicorn/prefer-string-replace-all": "off",
  },
  overrides: [
    {
      files: [
        "apps/api/scripts/**",
        "apps/api/src/index.ts",
        "apps/api/src/jobs/**",
        "apps/api/src/email/**",
      ],
      rules: {
        "no-console": "off",
      },
    },
  ],
});
