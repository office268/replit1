import { defineConfig } from "vitest/config";
import path from "path";
import { fileURLToPath } from "url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

export default defineConfig({
  test: {
    environment: "node",
    include: ["lib/**/*.test.ts", "artifacts/**/*.test.ts"],
    globals: true,
  },
  resolve: {
    alias: {
      "@workspace/api-zod": path.resolve(__dirname, "lib/api-zod/src/index.ts"),
      "@workspace/db": path.resolve(__dirname, "lib/db/src/index.ts"),
      "@workspace/integrations-openai-ai-server": path.resolve(
        __dirname,
        "lib/integrations-openai-ai-server/src/index.ts"
      ),
    },
  },
});
