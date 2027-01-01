import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
export default defineConfig({
  plugins:[react()], publicDir:false, build:{ outDir:'renderer-dist', sourcemap:false,
    commonjsOptions:{include:[/node_modules/,/battle\.cjs$/]} }
})
