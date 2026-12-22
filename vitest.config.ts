import { defineConfig } from "vitest/config";

export default defineConfig({
  // Login tests hash passwords with scrypt and take 1-3 s; under load they can pass the 5 s default.
  test: { include: ["tests/**/*.test.ts"], testTimeout: 15000 },
});
