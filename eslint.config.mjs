import js from "@eslint/js";
import globals from "globals";

export default [
  {
    ignores: [
      ".venv/**",
      "web/dashboard/playerimg.js",
      "web/dashboard/playermeta.js",
      "web/dashboard/rebuilt.js",
      "web/dashboard/landing/**",
      "web/dashboard/playerids/**",
      "web/dashboard/cohorts/**",
      "web/dashboard/index.js",
      "web/dashboard/rankings.js",
      "web/dashboard/schedule.js",
    ],
  },
  js.configs.recommended,
  {
    files: ["**/*.js"],
    languageOptions: { ecmaVersion: 2023, sourceType: "script", globals: globals.browser },
    rules: {
      // Page scripts share globals across files, so only unused local names are certain mistakes.
      "no-undef": "off",
      "no-unused-vars": ["error", { vars: "local", args: "none", caughtErrors: "none" }],
      "no-empty": ["error", { allowEmptyCatch: true }],
      "no-redeclare": ["error", { builtinGlobals: false }],
    },
  },
  { files: ["web/landing-3d.js"], languageOptions: { sourceType: "module" } },
];
