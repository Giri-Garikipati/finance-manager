import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// Vite runs the app while you work on it (npm run dev) and builds the
// finished files for Vercel (npm run build). Vitest uses the same settings.
export default defineConfig({
  plugins: [react()],
  server: { port: 5173, strictPort: true },
  test: { environment: "node" },
});
