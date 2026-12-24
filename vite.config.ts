import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig, loadEnv } from 'vite'

// Anything named VITE_* is published to every visitor, so a secret key must never get this far.
function isSecretKey(key: string) {
  if (key.startsWith('sb_secret_')) return true
  const payload = key.split('.')[1]
  if (!payload) return false
  try {
    return JSON.parse(Buffer.from(payload, 'base64url').toString()).role !== 'anon'
  } catch {
    return false
  }
}

export default defineConfig(({ command, mode }) => {
  const env = loadEnv(mode, process.cwd(), 'VITE_')
  const key = env.VITE_SUPABASE_PUBLISHABLE_KEY ?? ''
  if (isSecretKey(key)) {
    throw new Error('VITE_SUPABASE_PUBLISHABLE_KEY holds a secret key. Use the publishable key (sb_publishable_...).')
  }
  if (command === 'build' && (!env.VITE_SUPABASE_URL || !key)) {
    throw new Error('Set VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY before building. See .env.example.')
  }
  return {
    plugins: [react(), tailwindcss()],
    server: { host: '0.0.0.0', port: 3000, strictPort: true, allowedHosts: ['.e2b.app'] },
    preview: { host: '0.0.0.0', port: 3000, strictPort: true, allowedHosts: ['.e2b.app'] },
  }
})
