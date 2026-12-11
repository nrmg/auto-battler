import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  // relative Pfade, damit die Seite auch unter https://<name>.github.io/<repo>/ funktioniert
  base: './',
})
