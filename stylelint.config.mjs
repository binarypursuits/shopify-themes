/** @type {import("stylelint").Config} */
export default {
  extends: [
    // Correctness + modern CSS conventions
    "stylelint-config-standard",
    // Formatting rules (indentation, spacing, quotes, etc.) — enables autoformat via --fix
    "@stylistic/stylelint-config",
  ],
  ignoreFiles: ["dist/**", "node_modules/**", "theme-table/**"],
  rules: {
    "@stylistic/indentation": 2,
    "@stylistic/string-quotes": "double",
    "@stylistic/max-line-length": null,
    // Allow compact one-line rules like `.a { color: red; margin: 0 }` (not auto-fixable anyway)
    "declaration-block-single-line-max-declarations": null,
  },
};
