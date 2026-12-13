import { spawn } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { defineConfig, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'

// Local development only. The deployed site uses the Pages workflow.
const localNews: Plugin = {
  name: 'sentinel-local-news',
  apply: 'serve',
  configureServer(server) {
    const interval = 30 * 60 * 1000
    let timer: ReturnType<typeof setTimeout>
    let stopped = false
    let updated = 0
    try { updated = JSON.parse(readFileSync('public/news.json','utf8')).updated || 0 }
    catch { /* A missing snapshot will be fetched at startup. */ }
    const collect = () => {
      const task = spawn(process.execPath, ['scripts/refresh.mjs'], {stdio:'inherit'})
      task.on('error', error => server.config.logger.error(error.message))
      task.on('close', code => {
        if (stopped) return
        if (code === 0) server.ws.send({type:'custom',event:'sentinel:updated'})
        timer = setTimeout(collect, interval)
      })
    }
    timer = setTimeout(collect, Math.max(0, interval - (Date.now() - updated)))
    server.httpServer?.once('close', () => { stopped = true; clearTimeout(timer) })
  },
}

// Relative URLs work at both github.io/<repository>/ and the domain root.
export default defineConfig({
  plugins: [react(),localNews],
  server: {
    host: '127.0.0.1',
    watch: {ignored: ['**/public/news.json*', '**/.cache/**']},
  },
  base: './',
})
