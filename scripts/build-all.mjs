#!/usr/bin/env node
/**
 * Builds the extension for every browser Extension.js can target with a
 * downloadable package. Chromium-based and Gecko-based browsers share the
 * same sources; the manifest `chromium:` / `firefox:` prefixes are resolved
 * per target by Extension.js.
 *
 * Output: release/<name>-<version>-<browser>.zip + release/SHA256SUMS.txt
 */
import {spawnSync} from 'node:child_process'
import {createHash} from 'node:crypto'
import {
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync
} from 'node:fs'
import {join, resolve} from 'node:path'

// Safari is intentionally excluded: it needs macOS/Xcode and is not
// installable from a zip package. The generic `chromium-based` and
// `gecko-based` aliases duplicate the concrete browsers below.
const BROWSERS = [
  // Chromium family
  'chrome',
  'chromium',
  'edge',
  'brave',
  'opera',
  'vivaldi',
  'yandex',
  // Gecko family
  'firefox',
  'waterfox',
  'librewolf',
  'zen',
  'floorp'
]

const root = resolve(import.meta.dirname, '..')
const outDir = join(root, 'release')
const pnpm = process.platform === 'win32' ? 'pnpm.cmd' : 'pnpm'

const manifest = JSON.parse(readFileSync(join(root, 'src/manifest.json'), 'utf8'))

rmSync(outDir, {recursive: true, force: true})
mkdirSync(outDir, {recursive: true})

const failures = []

for (const browser of BROWSERS) {
  console.log(`\n▸ Building ${browser}…`)
  const result = spawnSync(
    pnpm,
    [
      'exec',
      'extension',
      'build',
      '--browser',
      browser,
      '--zip',
      '--zip-dir',
      'release',
      '--silent'
    ],
    {cwd: root, stdio: 'inherit'}
  )

  if (result.status !== 0) {
    failures.push(browser)
    console.error(`✗ ${browser} failed (exit ${result.status ?? 'signal'})`)
  }
}

const zips = readdirSync(outDir)
  .filter((file) => file.endsWith('.zip'))
  .sort()

if (zips.length > 0) {
  const checksums = zips.map((file) => {
    const hash = createHash('sha256')
      .update(readFileSync(join(outDir, file)))
      .digest('hex')
    return `${hash}  ${file}`
  })
  writeFileSync(join(outDir, 'SHA256SUMS.txt'), `${checksums.join('\n')}\n`)
}

console.log('\n──────────────────────────────────────────────')
console.log(` ${manifest.name} ${manifest.version} — ${zips.length} package(s) in release/`)
console.log('──────────────────────────────────────────────')
for (const file of zips) {
  const size = (statSync(join(outDir, file)).size / 1024).toFixed(1)
  console.log(`  ${file.padEnd(42)} ${size.padStart(7)} KB`)
}
if (existsSync(join(outDir, 'SHA256SUMS.txt'))) {
  console.log('  SHA256SUMS.txt')
}

if (failures.length > 0) {
  console.error(`\nFailed browsers: ${failures.join(', ')}`)
  process.exit(1)
}
