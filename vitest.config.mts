import { defineConfig } from "vitest/config";

export default defineConfig({
  // Resolves the "@/..." imports using the paths in tsconfig.json.
  resolve: { tsconfigPaths: true },
  test: {
    // Only server-side code is tested so far, so no browser environment is needed.
    environment: "node",
    include: ["src/**/*.test.ts"],
    // Tests must never call the real Groq API.
    env: { GROQ_API_KEY: "test-key" },
  },
});
