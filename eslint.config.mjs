import typescriptEslint from "typescript-eslint";
import globals from "globals";
import js from "@eslint/js";
import { defineConfig } from "eslint/config";

export default defineConfig({
    files: ["**/*.ts"],
    extends: [
        js.configs.recommended,
        typescriptEslint.configs.recommended,
    ],
    languageOptions: {
        globals: {
            ...globals.browser,
            ...globals.node,
        },
        parser: typescriptEslint.parser,
        sourceType: "module",
        parserOptions: {
            projectService: true,
        },
    },
    rules: {
        "sort-imports": ["error", {
            ignoreDeclarationSort: true,
        }],
        "@typescript-eslint/no-unused-vars": ["error", { argsIgnorePattern: "^_" }],
    },
});
