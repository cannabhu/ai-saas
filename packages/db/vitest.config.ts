import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    passWithNoTests: true,
    // One file at a time: each file's pglite peaks at ~850 MB, and parallel files run out of memory.
    fileParallelism: false,
  },
});
