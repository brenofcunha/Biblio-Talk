import path from "node:path";
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

const mobileDir = path.resolve(__dirname, "../mobile");
const nmDir = path.resolve(__dirname, "node_modules");

export default defineConfig({
  plugins: [react()],
  resolve: {
    dedupe: ["react", "react-dom"],
    alias: [
      { find: /^react$/, replacement: path.join(nmDir, "react") },
      {
        find: /^react\/jsx-runtime$/,
        replacement: path.join(nmDir, "react/jsx-runtime"),
      },
      {
        find: /^react\/jsx-dev-runtime$/,
        replacement: path.join(nmDir, "react/jsx-dev-runtime"),
      },
      { find: /^react-dom$/, replacement: path.join(nmDir, "react-dom") },
      {
        find: /^react-dom\/client$/,
        replacement: path.join(nmDir, "react-dom/client"),
      },
      {
        find: /^react-native-web$/,
        replacement: path.join(nmDir, "react-native-web"),
      },
      { find: /^lucide-react$/, replacement: path.join(nmDir, "lucide-react") },
      { find: "@lume-mobile", replacement: mobileDir },
    ],
  },
  server: {
    port: 5173,
    fs: {
      allow: [__dirname, mobileDir],
    },
  },
});
