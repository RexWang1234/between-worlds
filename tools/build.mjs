import { build } from 'vite'

// Independent entry points keep each preview usable as single local files.
await build({ base: './' })
for (const input of ['study.html', 'run.html', 'city.html'])
  await build({
    base: './',
    build: {
      emptyOutDir: false,
      copyPublicDir: false,
      rolldownOptions: { input },
    },
  })
