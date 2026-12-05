// @ts-check
import path from "node:path";
import js from "@eslint/js";
import tseslint from "typescript-eslint";
import nextVitals from "eslint-config-next/core-web-vitals";
import globals from "globals";

export default tseslint.config(
  {
    ignores: [
      "**/node_modules/**",
      "**/.next/**",
      "**/dist/**",
      "**/coverage/**",
      "**/next-env.d.ts",
    ],
  },
  js.configs.recommended,
  ...tseslint.configs.strict,
  {
    languageOptions: {
      globals: { ...globals.node },
    },
    rules: {
      "@typescript-eslint/no-explicit-any": "error",
    },
  },
  // Next.js rules, scoped to the web app only.
  ...nextVitals.map((config) => ({
    ...config,
    files: ["apps/web/**/*.{js,jsx,mjs,ts,tsx}"],
  })),
  {
    files: ["apps/web/**/*.{js,jsx,mjs,ts,tsx}"],
    settings: { next: { rootDir: path.join(import.meta.dirname, "apps/web/") } },
  },
  {
    files: ["apps/widget/src/**/*.ts"],
    languageOptions: { globals: { ...globals.browser } },
  },
);
