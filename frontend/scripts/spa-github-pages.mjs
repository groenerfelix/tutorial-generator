import fs from "node:fs"
import path from "node:path"
import { fileURLToPath } from "node:url"

const frontendRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..")
const dist = path.join(frontendRoot, "dist")
const indexPath = path.join(dist, "index.html")
const notFoundPath = path.join(dist, "404.html")

if (!fs.existsSync(indexPath)) {
  console.error(`[spa-github-pages] ${indexPath} missing; run vite build first`)
  process.exit(1)
}

fs.copyFileSync(indexPath, notFoundPath)
console.log(`[spa-github-pages] wrote ${notFoundPath} for GitHub Pages SPA fallback`)
