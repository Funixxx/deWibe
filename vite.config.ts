import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
export default defineConfig({ build:{rollupOptions:{output:{inlineDynamicImports:true}},assetsInlineLimit:100000},plugins: [react()] })