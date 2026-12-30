import { defineConfig } from "vite";
import react from "@vitejs/plugin-react-swc";
import path from "path";
import { componentTagger } from "lovable-tagger";

// https://vitejs.dev/config/
export default defineConfig(({ mode, command }) => {
  // Mode démo (développement seulement) : `VITE_DEMO=1 npm run dev` remplace le
  // client Supabase par un faux client à données fictives (src/demo/demoClient.ts).
  // Jamais actif pour `vite build` : la production garde toujours le vrai client.
  const demo = command === "serve" && process.env.VITE_DEMO === "1";

  return {
    // Sous-chemin facultatif (30/12/2026) : l'image Coolify est servie par TechFlow OS sous /leave/ (même origine que l'OS,
    // la session n'est plus effacée par Safari dans l'iframe). Vercel garde la racine.
    base: process.env.VITE_BASE || "/",
    server: {
      host: "::",
      port: 8080,
      hmr: {
        overlay: false,
      },
    },
    plugins: [react(), mode === "development" && componentTagger()].filter(Boolean),
    resolve: {
      alias: [
        ...(demo
          ? [{ find: "@/integrations/supabase/client", replacement: path.resolve(__dirname, "./src/demo/demoClient.ts") }]
          : []),
        { find: "@", replacement: path.resolve(__dirname, "./src") },
      ],
    },
  };
});
