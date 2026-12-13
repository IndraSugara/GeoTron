import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import cesium from 'vite-plugin-cesium'

/**
 * Plugin build untuk menghasilkan `precache-manifest.json` berisi seluruh
 * aset produksi (JS/CSS ber-hash) agar Service Worker (public/sw.js) dapat
 * langsung menyimpannya saat instalasi pertama.
 */
function geotronPrecacheManifest() {
  return {
    name: 'geotron-precache-manifest',
    apply: 'build',
    generateBundle(_, bundle) {
      // Sertakan /cesium/Cesium.js & widgets.css yang disuntikkan vite-plugin-cesium
      // ke index.html agar aplikasi tidak crash (blank screen) saat reload offline.
      const assets = new Set([
        '/',
        '/index.html',
        '/favicon.svg',
        '/manifest.webmanifest',
        '/cesium/Cesium.js',
        '/cesium/Widgets/widgets.css',
      ])
      for (const fileName of Object.keys(bundle)) {
        if (fileName.endsWith('.map')) continue
        if (fileName.startsWith('cesium/')) continue
        assets.add(`/${fileName.replace(/^\/+/, '')}`)
      }
      this.emitFile({
        type: 'asset',
        fileName: 'precache-manifest.json',
        source: JSON.stringify(
          {
            version: new Date().toISOString(),
            assets: Array.from(assets),
          },
          null,
          2,
        ),
      })
    },
  }
}

export default defineConfig({
  plugins: [react(), cesium(), geotronPrecacheManifest()],
})
