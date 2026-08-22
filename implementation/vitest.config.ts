import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    globals: false,
    environment: "node",
    include: [
      "packages/**/src/**/*.test.ts",
      "tests/**/*.test.ts"
    ],
    testTimeout: 10_000,
    hookTimeout: 10_000,
    reporters: ["default"]
  }
});
