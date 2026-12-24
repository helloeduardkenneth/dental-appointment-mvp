import js from "@eslint/js";
import tseslint from "typescript-eslint";

export default tseslint.config(
  {
    ignores: [
      "**/node_modules/**",
      "**/.next/**",
      "**/dist/**",
      "**/out/**",
      "**/coverage/**",
      "**/next-env.d.ts",
      "**/playwright-report/**",
      "**/test-results/**",
      "scripts/**",
    ],
  },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    rules: {
      "@typescript-eslint/no-unused-vars": [
        "error",
        { argsIgnorePattern: "^_", varsIgnorePattern: "^_" },
      ],
      "@typescript-eslint/consistent-type-imports": [
        "error",
        { prefer: "type-imports" },
      ],
    },
  },
  // Boundary 1: packages/contracts cannot import Prisma or @dental/db
  {
    files: ["packages/contracts/src/**/*.ts"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            {
              group: ["@prisma/client", "@prisma/*", "@dental/db", "@dental/db/*", "next", "next/*"],
              message: "packages/contracts must remain pure Zod DTOs with zero Prisma, DB, or Next.js imports.",
            },
          ],
        },
      ],
    },
  },
  // Boundary 2: packages/domain cannot import Next.js, Prisma, or @dental/db
  {
    files: ["packages/domain/src/**/*.ts"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            {
              group: ["@prisma/client", "@prisma/*", "@dental/db", "@dental/db/*", "next", "next/*"],
              message: "packages/domain must remain pure TypeScript with zero Next.js, Prisma, or DB imports.",
            },
          ],
        },
      ],
    },
  },
  // Boundary 3: UI routes and components cannot import Prisma or @dental/db
  {
    files: [
      "src/app/(patient)/**/*.{ts,tsx}",
      "src/app/(dentist)/**/*.{ts,tsx}",
      "src/components/**/*.{ts,tsx}",
    ],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            {
              group: ["@prisma/client", "@prisma/*", "@dental/db", "@dental/db/*"],
              message: "UI routes and components must never import @prisma/client or @dental/db directly. Use @dental/contracts and API endpoints.",
            },
          ],
        },
      ],
    },
  },
  // Boundary 4: apps/web API routes should use @dental/db repositories/mappers, never raw @prisma/client
  {
    files: ["src/app/api/**/*.{ts,tsx}"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            {
              group: ["@prisma/client", "@prisma/*"],
              message: "API routes must not import @prisma/client directly; use @dental/db repositories and DTO mappers.",
            },
          ],
        },
      ],
    },
  }
);
