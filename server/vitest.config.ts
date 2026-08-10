import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    environment: "node",
    exclude: ["dist/**", "node_modules/**"],
    globalSetup: ["./src/test/setup-integration.ts"],
    fileParallelism: false,
  },
});
