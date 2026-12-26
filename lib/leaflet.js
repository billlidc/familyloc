// Keep third-party JS off the authenticated page's network path.
// Copy only the pinned Leaflet distribution and its required copyright notice.
import { copyFileSync, existsSync, mkdirSync } from 'node:fs'
export function prepareLeaflet() {
  const dir = 'node_modules/leaflet'
  if (!existsSync(dir + '/dist/leaflet.js')) {
    if (process.env.VERCEL)
      throw Error('Missing Leaflet. Install the locked dependencies before building.')
    console.warn(
      'Leaflet unavailable — run npm ci for map rendering. Coordinates and links remain available.'
    )
    return false
  }
  mkdirSync('public/leaflet', { recursive: true })
  for (const file of ['leaflet.js', 'leaflet.css'])
    copyFileSync(dir + '/dist/' + file, 'public/leaflet/' + file)
  copyFileSync(dir + '/LICENSE', 'public/leaflet/LICENSE.txt')
  return true
}

// Only used by the local SQLite demo when the pinned npm package is unavailable.
// Keep the production CSP same-origin for scripts and styles.
export function demoPage(html) {
  if (existsSync('public/leaflet/leaflet.js')) return html
  const cdn = 'https://unpkg.com/leaflet@1.9.4/dist/'
  return html
    .replace(
      "default-src 'self';",
      "default-src 'self'; script-src 'self' https://unpkg.com; style-src 'self' https://unpkg.com;"
    )
    .replace(
      'href="/leaflet/leaflet.css"',
      `href="${cdn}leaflet.css" crossorigin="anonymous" integrity="sha256-p4NxAoJBhIIN+hmNHrzRCf9tD/miZyoHS5obTRR9BMY="`
    )
    .replace(
      'src="/leaflet/leaflet.js"',
      `src="${cdn}leaflet.js" crossorigin="anonymous" integrity="sha256-20nQCchB9co0qIjJZRGuk2/Z9VM+kNiyxNV1lvTlZBo="`
    )
}
