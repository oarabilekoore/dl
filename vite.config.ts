import { defineConfig, type Plugin } from "vite";
import { compile } from "./src/compiler";

function dlPlugin(): Plugin {
  return {
    name: "vite-plugin-dl",
    transform(code, id) {
      if (!id.endsWith(".dl")) return null;
      return {
        code: compile(code),
        map: null,
      };
    },
  };
}

export default defineConfig({
  plugins: [dlPlugin()],
});
