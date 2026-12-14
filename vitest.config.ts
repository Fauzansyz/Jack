import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    include: ["tests/**/*.test.ts"],
    environment: "node",
    pool: "forks", // process.chdir() dipakai di test generator
    testTimeout: 15000,
  },
});
