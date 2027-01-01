import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vite'

// Three pages: the marketing landing at the root, the editor at /app/ and
// the owner's accounts page at /admin/.
// Keeping them in one project means one build and one deploy, and it leaves
// the root path free for published tour URLs later.
export default defineConfig({
  // Relative asset paths, so a build works from a domain root or a subpath.
  base: './',
  build: {
    rollupOptions: {
      input: {
        landing: fileURLToPath(new URL('./index.html', import.meta.url)),
        app: fileURLToPath(new URL('./app/index.html', import.meta.url)),
        admin: fileURLToPath(new URL('./admin/index.html', import.meta.url)),
      },
    },
  },
})
