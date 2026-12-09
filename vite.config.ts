import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { cloudflare } from '@cloudflare/vite-plugin'

// Versión de este build, igual para la página y el Worker: /cum recarga las pestañas que quedaron con código
// viejo (plan/20-cumple-en-vivo.md). En Workers Builds es el commit. Vite carga este archivo más de una vez
// por build (página y Worker), así que la hora se guarda en el entorno para que sea la misma en los dos
const buildId = (process.env.ALEPATATA_BUILD_ID ??=
  process.env.WORKERS_CI_COMMIT_SHA?.slice(0, 12) || Date.now().toString(36))

export default defineConfig({
  plugins: [react(), tailwindcss(), cloudflare()],
  define: { __BUILD_ID__: JSON.stringify(buildId) },
})
