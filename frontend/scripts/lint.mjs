import { readdir, readFile } from 'node:fs/promises'
import { join, relative } from 'node:path'
import { fileURLToPath } from 'node:url'
import { parse } from '@babel/parser'
import traverseModule from '@babel/traverse'
import postcss from 'postcss'

const traverse = traverseModule.default
const root = fileURLToPath(new URL('../src/', import.meta.url))
const errors = []
let checked = 0

async function walk(dir) {
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name)
    if (entry.isDirectory()) await walk(path)
    else if (/\.(js|jsx|css)$/.test(entry.name)) await check(path)
  }
}

async function check(path) {
  const source = await readFile(path, 'utf8')
  const label = relative(root, path)
  checked++
  try {
    if (path.endsWith('.css')) {
      postcss.parse(source, { from: path })
      return
    }
    const ast = parse(source, { sourceType: 'module', plugins: ['jsx'], errorRecovery: false })
    traverse(ast, {
      ObjectExpression({ node }) {
        const seen = new Set()
        for (const prop of node.properties) {
          if (prop.type !== 'ObjectProperty' || prop.computed) continue
          const key = prop.key.type === 'Identifier' ? prop.key.name : prop.key.type === 'StringLiteral' ? prop.key.value : null
          if (key === null) continue
          if (seen.has(key)) errors.push(`${label}:${prop.loc.start.line} duplicate object key: ${key}`)
          seen.add(key)
        }
      },
      JSXOpeningElement({ node }) {
        const seen = new Set()
        for (const prop of node.attributes) {
          if (prop.type !== 'JSXAttribute') continue
          const key = prop.name.name
          if (seen.has(key)) errors.push(`${label}:${prop.loc.start.line} duplicate JSX attribute: ${key}`)
          seen.add(key)
        }
      }
    })
  } catch (error) {
    errors.push(`${label}: ${error.message}`)
  }
}

await walk(root)
if (errors.length) {
  console.error(errors.join('\n'))
  process.exitCode = 1
} else {
  console.log(`Lint passed: parsed ${checked} frontend JS, JSX, and CSS files; no duplicate keys or JSX attributes.`)
}
