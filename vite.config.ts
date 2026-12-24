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

// A blank variable on the host would otherwise replace the value in .env.production with nothing.
for (const name of ['VITE_SUPABASE_URL', 'VITE_SUPABASE_PUBLISHABLE_KEY']) {
  const value = process.env[name]
  if (value === undefined) continue
  if (value.trim()) process.env[name] = value.trim()
  else delete process.env[name]
}

export default defineConfig(({ command, mode }) => {
  const env = loadEnv(mode, process.cwd(), 'VITE_')
  const url = env.VITE_SUPABASE_URL ?? ''
  const key = env.VITE_SUPABASE_PUBLISHABLE_KEY ?? ''
  if (isSecretKey(key)) {
    throw new Error('VITE_SUPABASE_PUBLISHABLE_KEY holds a secret key. Use the publishable key (sb_publishable_...).')
  }
  if (command === 'build' && (!url || !key)) {
    throw new Error('Set VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY before building. See .env.example.')
  }
  if (url && !/^https?:\/\/[^\s/]+\/?$/.test(url)) {
    throw new Error('VITE_SUPABASE_URL is not a project URL. Expected something like https://abcdefgh.supabase.co')
  }
  return {
    plugins: [react(), tailwindcss()],
    server: { host: '0.0.0.0', port: 3000, strictPort: true, allowedHosts: ['.e2b.app'] },
    preview: { host: '0.0.0.0', port: 3000, strictPort: true, allowedHosts: ['.e2b.app'] },
  }
})
