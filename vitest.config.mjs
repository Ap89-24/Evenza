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
    testTimeout: 20000,
    include: ["tests/**/*.test.{js,mjs,ts,jsx}"],
    setupFiles: ["./tests/vitest-setup.mjs"],
    coverage: {
      provider: "v8",
      reporter: ["text", "lcov"],
      include: [
        "convex/**/*.js",
        "app/api/**/*.js",
        "app/**/*.jsx",
        "components/**/*.jsx",
        "lib/**/*.js",
      ],
      exclude: ["convex/_generated/**"],
    },
  },
});
