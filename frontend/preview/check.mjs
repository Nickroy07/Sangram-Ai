// Local only. Serve the built files through Playwright without opening a port.
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { lstatSync, readdirSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

const require = createRequire(import.meta.url)
const { chromium } = require('playwright-core')
const axe = require('axe-core')
const root = new URL('./dist/', import.meta.url)
const origin = 'https://preview.invalid/'
// Reject mixed app/preview output, including unrequested files and symlinks.
assert.deepEqual(readdirSync(root).sort(), ['assets', 'index.html'])
assert(lstatSync(new URL('assets', root)).isDirectory())
const bundles = readdirSync(new URL('assets/', root))
assert.equal(bundles.length, 2)
for (const type of ['css', 'js']) {
  assert(bundles.some(name => /^index-[\w-]+\.(css|js)$/.test(name) && name.endsWith('.' + type)))
}
const assets = ['index.html', ...bundles.map(name => 'assets/' + name)]
for (const file of assets) assert(lstatSync(new URL(file, root)).isFile())
const browser = await chromium.launch(process.env.CHROME_BIN
  ? { executablePath: process.env.CHROME_BIN }
  : { channel: 'chrome' })
try {
  const context = await browser.newContext({ serviceWorkers: 'block', hasTouch: true })
  const requests = []
  const errors = []
  context.on('request', req => requests.push(req.url()))
  await context.route('**/*', route => {
    const file = assets.find(name => origin + name === route.request().url())
    if (!file || route.request().method() !== 'GET') {
      errors.push('Unexpected request outside the static preview')
      return route.abort()
    }
    return route.fulfill({ path: fileURLToPath(new URL(file, root)) })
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
  for (const width of [320, 390, 768, 1280]) {
    const start = requests.length
    await page.setViewportSize({ width, height: width === 320 ? 568 : 800 })
    await page.emulateMedia({ reducedMotion: width < 768 ? 'reduce' : 'no-preference' })
    await page.goto(origin + 'index.html')
    await disclosure.waitFor()
    assert.equal(await liveControls.count(), 0)
    assert(await disclosure.evaluate(el => el.getBoundingClientRect().bottom <= innerHeight))
    const policy = await page.locator('meta[http-equiv="Content-Security-Policy"]').getAttribute('content')
    const directives = policy.split(';').map(value => value.trim())
    for (const name of ['default-src', 'connect-src', 'form-action', 'base-uri']) {
      assert(directives.includes(name + " 'none'"), name + ' must stay blocked')
    }
    assert.equal(await page.locator('link[rel~="preconnect"], link[rel~="dns-prefetch"]').count(), 0)
    assert.equal(await button('Engineering').getAttribute('aria-pressed'), 'true')
    assert.equal(await button('One team').getAttribute('aria-pressed'), 'true')
    assert.equal(await result.innerText(), 'Start with a modular monolith.')
    await page.keyboard.press('Tab')
    assert(await button('Engineering').evaluate(el => el.matches(':focus-visible')))
    await button('One team').focus()
    await page.keyboard.press('Tab')
    await page.keyboard.press('Space')
    assert.equal(await button('Independent teams').getAttribute('aria-pressed'), 'true')
    assert.equal(await result.innerText(), 'Extract one independently deployed service.')
    if (width < 768) assert.equal(await page.evaluate(() => document.getAnimations().length), 0)
    for (const category of ['Product', 'Research', 'Engineering']) {
      await button(category).click()
      const options = page.getByRole('group', { name: 'Change the assumption' }).getByRole('button')
      const initial = await result.innerText()
      if (width < 768) await options.last().tap()
      else await options.last().click()
      assert.notEqual(await result.innerText(), initial)
      assert.equal(await liveControls.count(), 0)
      if (width < 768) await options.first().tap()
      else await options.first().click()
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
    assert.deepEqual(requests.slice(start).sort(), assets.map(file => origin + file).sort())
    assert.deepEqual(errors, [])
    console.log(width, 'px passed • only HTML, CSS and JS • zero axe violations')
  }
} finally {
  await browser.close()
}
