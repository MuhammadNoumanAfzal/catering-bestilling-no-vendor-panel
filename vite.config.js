import { defineConfig, loadEnv } from "vite";
import process from "node:process";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), "");
  const endpoint = new URL(env.VITE_GRAPHQL_API_URL || env.VITE_GRAPHQL_URL || "https://api.gocatering.no/graphql/");
  if (!['http:', 'https:'].includes(endpoint.protocol)) throw new Error('Invalid GraphQL endpoint protocol');
  return {
    plugins: [react(), tailwindcss()],
    server: {
      proxy: {
        "/__dev_graphql": {
          target: endpoint.origin,
          changeOrigin: true,
          rewrite: path => path.replace(/^\/__dev_graphql/, endpoint.pathname + endpoint.search),
          configure: proxy => proxy.on('proxyReq', proxyReq => proxyReq.removeHeader('origin')),
        },
      },
    },
  };
});
