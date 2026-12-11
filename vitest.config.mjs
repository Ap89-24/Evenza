import { defineConfig } from "vitest/config";
import path from "node:path";
import { fileURLToPath } from "node:url";

const rootDir = path.dirname(fileURLToPath(import.meta.url));

export default defineConfig({
  resolve: {
    alias: {
      "@": rootDir,
      "node:test": path.join(rootDir, "tests", "vitest-node-test-shim.mjs"),
    },
  },
  test: {
    environment: "node",
    include: ["tests/**/*.test.{js,mjs,ts}"],
    setupFiles: ["./tests/vitest-setup.mjs"],
    coverage: {
      provider: "v8",
      reporter: ["text", "lcov"],
      include: ["convex/**/*.js", "app/api/**/*.js", "lib/**/*.js"],
      exclude: ["convex/_generated/**"],
    },
  },
});
