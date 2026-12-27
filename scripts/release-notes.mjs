// Collect shared changesets once, retaining multiline descriptions and their package names.
import { readFileSync, readdirSync, existsSync } from 'node:fs'
import { join } from 'node:path'

const root = new URL('../packages/', import.meta.url).pathname
const read = (dir, file) => readFileSync(join(root, dir, file), 'utf8')
const train = JSON.parse(read('pcbjs', 'package.json')).version

function section(changelog, version) {
  const lines = changelog.split('\n')
  const start = lines.indexOf(`## ${version}`)
  if (start < 0) return []
  const end = lines.findIndex((line, i) => i > start && line.startsWith('## '))
  return lines.slice(start + 1, end < 0 ? undefined : end)
}

const changes = new Map()
const links = []
const tag = encodeURIComponent(`@pcbjs/pcbjs@${train}`)
for (const dir of readdirSync(root).sort()) {
  if (!existsSync(join(root, dir, 'CHANGELOG.md'))) continue
  const { name, version } = JSON.parse(read(dir, 'package.json'))
  if (version !== train) continue
  const body = section(read(dir, 'CHANGELOG.md'), version).join('\n')
  for (const entry of body.split(/^(?=- |### )/m)) {
    if (!entry.startsWith('- ') || entry.startsWith('- Updated dependencies')) continue
    const note = entry.trim()
    if (!changes.has(note)) changes.set(note, [])
    changes.get(note).push(name)
  }
  links.push(`- [${name}](https://github.com/pcbjs/pcbjs/blob/${tag}/packages/${dir}/CHANGELOG.md)`)
}
const notes = [...changes]
  .sort((a, b) => b[1].length - a[1].length)
  .map(([note, packages]) => (packages.length === links.length ? note : `${note}\n\n  _${packages.join(', ')}_`))
  .join('\n\n')
process.stdout.write((notes.length <= 100000 ? notes : `Changes in pcbjs ${train} are detailed in the package changelogs:\n\n${links.join('\n')}`) + '\n')
