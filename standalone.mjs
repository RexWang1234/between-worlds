// Embed all assets needed for local file:// play in each standalone page.
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
const bytes = (name) => readFileSync('dist/' + name).toString('base64')
const data = (id, content) => '<script type="application/octet-stream" id="' + id + '">' + content + '</script>'
const image = (name) => data('art-' + name, 'data:image/png;base64,' + bytes('art/' + name + '.png'))
const model = (actor) => data(actor + '-glb', bytes('actors/' + actor + '.glb'))
const regions = (arcade = false) =>
  readdirSync('dist/art')
    .filter((file) => file.endsWith('.jpg') && (!arcade || /^(ward|quay|market)(-future)?[.]jpg$/.test(file)))
    .map((file) => data('art-' + file.slice(0, -4), 'data:image/jpeg;base64,' + bytes('art/' + file)))
    .join('')
mkdirSync('output', { recursive: true })
for (const [name, output] of [
  ['index', 'Between-Worlds'],
  ['study', 'Courier-Study'],
  ['run', 'Flight'],
  ['city', 'City'],
]) {
  const html = readFileSync('dist/' + name + '.html', 'utf8')
    .replaceAll('href="./city.html"', 'href="City.html"')
    .replaceAll('href="./run.html"', 'href="Flight.html"')
    .replaceAll('href="./index.html"', 'href="Between-Worlds.html"')
    .replaceAll('href="./index.html?realm=neon"', 'href="Between-Worlds.html?realm=neon"')
    .replace(
      /<link rel="stylesheet" crossorigin href="([^"]+)">/g,
      (_, path) => '<style>' + readFileSync('dist/' + path, 'utf8') + '</style>',
    )
    .replace(
      /<script type="module" crossorigin src="([^"]+)"><\/script>/,
      (_, path) =>
        model('courier') +
        (name === 'index'
          ? model('swordsman') + image('jade') + image('neon') + regions()
          : name === 'city'
            ? model('swordsman')
            : name === 'run'
              ? model('swordsman') + regions(true)
              : '') +
        '<script type="module">' +
        readFileSync('dist/' + path, 'utf8').replace(/<\/script/gi, '<\\/script') +
        '</script>',
    )
  if (
    !html.includes('id="courier-glb"') ||
    (name === 'city' && (!html.includes('id="swordsman-glb"') || !html.includes('href="Flight.html"'))) ||
    (name === 'run' &&
      (!html.includes('id="swordsman-glb"') ||
        !html.includes('id="art-quay-future"') ||
        !html.includes('id="art-ward"') ||
        !html.includes('href="Between-Worlds.html"'))) ||
    (name === 'index' &&
      (!html.includes('id="swordsman-glb"') ||
        !html.includes('href="Flight.html"') ||
        !html.includes('id="art-market"') ||
        !html.includes('id="art-vault-future"'))) ||
    html.includes('href="./assets/') ||
    html.includes('src="./assets/')
  )
    throw Error('Unexpected build output')
  writeFileSync('output/' + output + '.html', html)
}
