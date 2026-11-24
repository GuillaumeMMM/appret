import { defineConfig } from "vite";

const entries = {
  index: "src/index.ts",
  "tabs/index": "src/tabs/index.ts",
  "listbox/index": "src/listbox/index.ts",
  "menu/index": "src/menu/index.ts",
  "menu-button/index": "src/menu-button/index.ts",
  "define/tabs": "src/define/tabs.ts",
  "define/listbox": "src/define/listbox.ts",
  "define/menu": "src/define/menu.ts",
  "define/menu-button": "src/define/menu-button.ts",
};

export default defineConfig({
  build: {
    target: "es2022",
    minify: false,
    sourcemap: true,
    emptyOutDir: false,
    rolldownOptions: {
      output: { chunkFileNames: "chunks/[name].js" },
    },
    lib: {
      entry: entries,
      formats: ["es"],
      fileName: (_format, name) => `${name}.js`,
    },
  },
});
