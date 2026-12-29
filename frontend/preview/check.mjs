// Local only. Serve the built files through Playwright without opening a port.
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { lstatSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { unzipSync, zipSync } from 'fflate'
import { fileURLToPath } from 'node:url'

const require = createRequire(import.meta.url)
const { chromium } = require('playwright-core')
const axe = require('axe-core')
const root = new URL('./dist/', import.meta.url)
const origin = 'https://preview.invalid/'
// Reject mixed app/preview output, including unrequested files and symlinks.
// Use paths without a trailing slash so lstat inspects the directory entry.
assert(lstatSync(new URL('./dist', import.meta.url)).isDirectory(), 'Expected a real preview directory')
assert.deepEqual(readdirSync(root).sort(), ['assets', 'index.html'])
assert(lstatSync(new URL('assets', root)).isDirectory())
const bundles = readdirSync(new URL('assets/', root))
assert.equal(bundles.length, 2)
for (const type of ['css', 'js']) {
  assert(bundles.some(name => /^index-[\w-]+\.(css|js)$/.test(name) && name.endsWith('.' + type)))
}
const assets = ['index.html', ...bundles.sort().map(name => 'assets/' + name)]
for (const file of assets) assert(lstatSync(new URL(file, root)).isFile())

// Freeze just the allowlisted bytes. Audit what a reviewer will extract, even
// if another build changes the output directory while Chrome is running.
const source = Object.fromEntries(assets.map(file => [file, readFileSync(new URL(file, root))]))
const archive = zipSync(source, { level: 6, mtime: new Date(2000, 0, 1) })
const extracted = unzipSync(archive)
assert.deepEqual(Object.keys(extracted).sort(), [...assets].sort())
for (const file of assets) assert(source[file].equals(extracted[file]))
const types = { html: 'text/html; charset=utf-8', css: 'text/css', js: 'text/javascript' }

const browser = await chromium.launch(process.env.CHROME_BIN
  ? { executablePath: process.env.CHROME_BIN }
  : { channel: 'chrome' })

async function checkPreview(width, scale) {
  const hasTouch = width < 768
  const context = await browser.newContext({
    serviceWorkers: 'block',
    hasTouch,
    viewport: { width, height: width === 320 ? 568 : 800 },
    reducedMotion: hasTouch ? 'reduce' : 'no-preference',
  })
  const activate = locator => hasTouch ? locator.tap() : locator.click()
  const requests = []
  const errors = []
  context.on('request', req => requests.push(req.url()))
  await context.route('**/*', route => {
    const file = assets.find(name => origin + name === route.request().url())
    if (!file || route.request().method() !== 'GET') {
      errors.push('Unexpected request outside the static preview')
      return route.abort()
    }
    return route.fulfill({
      contentType: types[file.split('.').pop()],
      body: Buffer.from(extracted[file]),
    })
  })
  await context.routeWebSocket('**/*', socket => {
    errors.push('Unexpected socket')
    return socket.close()
  })
  const page = await context.newPage()
  context.on('page', () => errors.push('Unexpected new tab'))
  page.setDefaultTimeout(5000)
  page.on('pageerror', err => errors.push(err.message))
  page.on('console', msg => { if (msg.type() === 'error') errors.push(msg.text()) })
  const disclosure = page.getByText('Illustrative, not live model output', { exact: true })
  const button = name => page.getByRole('button', { name, exact: true })
  const result = page.getByRole('status').locator('strong')
  const liveControls = page.locator('a,form,input,textarea,iframe,[contenteditable]')
  // A clipped card can lose text without increasing the document width.
  const checkReflow = async () => {
    const overflow = await page.locator('main, main *').evaluateAll(nodes => nodes
      .filter(el => el.clientWidth && el.scrollWidth > el.clientWidth + 1)
      .map(el => el.getAttribute('class') || el.tagName))
    assert.deepEqual(overflow, [], 'Horizontal overflow inside the preview: ' + overflow.join(', '))
  }
  try {
    await page.goto(origin + 'index.html')
    await disclosure.waitFor()
    assert.equal(await liveControls.count(), 0)
    assert(await disclosure.evaluate(el => el.getBoundingClientRect().bottom <= innerHeight))
    const policy = await page.locator('head meta[http-equiv="Content-Security-Policy" i]').getAttribute('content')
    const directives = policy.split(';').map(value => value.trim().replace(/\s+/g, ' ')).filter(Boolean)
    assert.deepEqual(directives.sort(), [
      "base-uri 'none'", "connect-src 'none'", "default-src 'none'", "form-action 'none'",
      'img-src data:', "script-src 'self'", "style-src 'self'",
    ])
    assert.equal(await page.locator('head meta[name="referrer" i]').getAttribute('content'), 'no-referrer')
    assert.equal(await page.locator('link[rel~="preconnect"], link[rel~="dns-prefetch"]').count(), 0)
    if (scale > 1) {
      await page.evaluate(factor => {
        const root = document.documentElement
        root.style.fontSize = parseFloat(getComputedStyle(root).fontSize) * factor + 'px'
      }, scale)
      await checkReflow()
    }
    assert.equal(await button('Engineering').getAttribute('aria-pressed'), 'true')
    assert.equal(await button('One team').getAttribute('aria-pressed'), 'true')
    assert.equal(await result.innerText(), 'Start with a modular monolith.')
    await page.keyboard.press('Tab')
    assert(await button('Engineering').evaluate(el => el.matches(':focus-visible')))
    // The sticky notice must leave room for keyboard focus after text resizing.
    const bar = await page.locator('.studio-demo-bar').boundingBox()
    const first = await button('Engineering').boundingBox()
    assert(bar.y >= 0 && bar.y + bar.height <= first.y && first.y + first.height <= page.viewportSize().height)
    await button('One team').focus()
    await page.keyboard.press('Tab')
    await page.keyboard.press('Space')
    assert.equal(await button('Independent teams').getAttribute('aria-pressed'), 'true')
    assert.equal(await result.innerText(), 'Extract one independently deployed service.')
    if (width < 768) assert.equal(await page.evaluate(() => document.getAnimations().length), 0)
    for (const category of ['Product', 'Research', 'Engineering']) {
      await activate(button(category))
      assert.equal(await button(category).getAttribute('aria-pressed'), 'true')
      const options = page.getByRole('group', { name: 'Change the assumption' }).getByRole('button')
      await checkReflow()
      const initial = await result.innerText()
      await activate(options.last())
      assert.notEqual(await result.innerText(), initial)
      await checkReflow()
      assert.equal(await liveControls.count(), 0)
      await activate(options.first())
      assert.equal(await result.innerText(), initial)
      assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
      assert(await page.locator('button').evaluateAll(nodes => nodes.every(el => {
        const rect = el.getBoundingClientRect()
        return rect.height >= 44 && rect.left >= 0 && rect.right <= innerWidth
      })))
    }
    assert.equal(await liveControls.count(), 0)
    await page.evaluate(() => scrollTo(0, document.body.scrollHeight))
    assert(await disclosure.evaluate(el => {
      const rect = el.getBoundingClientRect()
      return rect.top >= 0 && rect.bottom <= innerHeight
    }))
    // Run the audit in the browser context, without fetching any scripts.
    await page.evaluate(axe.source)
    const issues = await page.evaluate(async () => (await window.axe.run()).violations.map(v => v.id))
    assert.deepEqual(issues, [])
    assert.deepEqual(await page.evaluate(() => [localStorage.length, sessionStorage.length, document.cookie]), [0, 0, ''])
    assert.deepEqual(await page.evaluate(async () => [
      (await indexedDB.databases()).length, (await caches.keys()).length,
    ]), [0, 0])
  } finally {
    await context.close()
  }
  assert.deepEqual(requests.sort(), assets.map(file => origin + file).sort())
  assert.deepEqual(errors, [])
  console.log(width, 'px', scale * 100 + '% text passed • only HTML, CSS and JS • zero axe violations', hasTouch ? '(touch)' : '(desktop)')
}

try {
  for (const [width, scale] of [[320, 1], [320, 2], [390, 1], [768, 1], [1280, 1]]) {
    await checkPreview(width, scale)
  }
} finally {
  await browser.close()
}

const digest = createHash('sha256').update(archive).digest('hex')
console.log('Preview ZIP SHA-256', digest)
if (process.argv.includes('--package')) {
  const dir = new URL('./review/', import.meta.url)
  mkdirSync(dir, { recursive: true })
  assert(lstatSync(new URL('./review', import.meta.url)).isDirectory(), 'Expected a real review directory')
  const output = new URL(`sangram-preview-${digest.slice(0, 12)}.zip`, dir)
  try {
    writeFileSync(output, archive, { flag: 'wx' })
  } catch (error) {
    if (error.code !== 'EEXIST' || !lstatSync(output).isFile()) throw error
  }
  assert(readFileSync(output).equals(archive), 'Existing archive differs from the checked preview')
  console.log('Local review only:', fileURLToPath(output))
}
