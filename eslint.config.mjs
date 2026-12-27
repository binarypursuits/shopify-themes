// @ts-check
/// <reference types="node" />
import js from "@eslint/js";
import stylistic from "@stylistic/eslint-plugin";
import { defineConfig, globalIgnores } from "eslint/config";
import globals from "globals";
import tseslint from "typescript-eslint";

export default defineConfig([
  globalIgnores(["dist/", "node_modules/", "theme-table/"]),

  // Extension source: TypeScript with type-aware linting
  {
    files: ["src/**/*.ts", "types/**/*.ts", "tests/**/*.ts"],
    extends: [
      js.configs.recommended,
      tseslint.configs.strictTypeChecked,
      tseslint.configs.stylisticTypeChecked,
    ],
    languageOptions: {
      parserOptions: {
        projectService: true,
        tsconfigRootDir: import.meta.dirname,
      },
      globals: {
        ...globals.browser,
        ...globals.webextensions,
      },
    },
    plugins: {
      "@stylistic": stylistic,
    },
    rules: {
      "@stylistic/dot-location": ["error", "property"],
      "@stylistic/indent": ["error", 2, { MemberExpression: 1 }],
      "@stylistic/quotes": ["error", "single", { avoidEscape: true }],
      "@stylistic/comma-dangle": "off",
      // 100 characters per line; URLs and regex literals can't be wrapped, so they are exempt.
      "@stylistic/max-len": [
        "error",
        { code: 100, tabWidth: 2, ignoreUrls: true, ignoreRegExpLiterals: true },
      ],
      // Always follow an if statement (including its else chain) with a blank line,
      // unless it is the last statement in its block.
      "@stylistic/padding-line-between-statements": [
        "error",
        { blankLine: "always", prev: "if", next: "*" },
      ],
      // Always use braces around if/else/loop bodies, even one-liners.
      curly: ["error", "all"],
      "@typescript-eslint/non-nullable-type-assertion-style": "off",
      "@typescript-eslint/no-unused-vars": [
        "error",
        { argsIgnorePattern: "^_", varsIgnorePattern: "^_" },
      ],
      "@typescript-eslint/consistent-type-imports": "error",
      "@typescript-eslint/no-floating-promises": "error",
      "@typescript-eslint/restrict-template-expressions": [
        "error",
        { allowNumber: true },
      ],
    },
  },

  // Tests run in Node (node:test) against the extension source, typed by tests/tsconfig.json
  {
    files: ["tests/**/*.ts"],
    languageOptions: {
      globals: globals.node,
    },
    rules: {
      // describe() and it() return promises that the node:test runner awaits itself
      "@typescript-eslint/no-floating-promises": [
        "error",
        {
          allowForKnownSafeCalls: [
            { from: "package", name: ["describe", "it", "test"], package: "node:test" },
          ],
        },
      ],
    },
  },

  // Node build scripts and config files
  {
    files: ["*.mjs", "*.js"],
    extends: [js.configs.recommended],
    languageOptions: {
      globals: globals.node,
    },
  },
]);
