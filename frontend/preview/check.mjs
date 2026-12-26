// Local only. Serve the built files through Playwright without opening a port.
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { readdirSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

const require = createRequire(import.meta.url)
const { chromium } = require('playwright-core')
const axe = require('axe-core')
const root = new URL('./dist/', import.meta.url)
const origin = 'https://preview.invalid/'
const assets = ['index.html', ...readdirSync(new URL('assets/', root)).map(name => 'assets/' + name)]
assert.equal(assets.length, 3)
const browser = await chromium.launch(process.env.CHROME_BIN
  ? { executablePath: process.env.CHROME_BIN }
  : { channel: 'chrome' })
try {
  const context = await browser.newContext({ serviceWorkers: 'block' })
  const requests = []
  const errors = []
  context.on('request', req => requests.push(req.url()))
  await context.route('**/*', route => {
    const file = assets.find(name => origin + name === route.request().url())
    if (!file) return route.abort()
    return route.fulfill({ path: fileURLToPath(new URL(file, root)) })
  })
  const page = await context.newPage()
  page.setDefaultTimeout(5000)
  page.on('websocket', () => errors.push('Unexpected socket'))
  page.on('pageerror', err => errors.push(err.message))
  page.on('console', msg => { if (msg.type() === 'error') errors.push(msg.text()) })
  const disclosure = page.getByText('Illustrative, not live model output', { exact: true })
  const button = name => page.getByRole('button', { name, exact: true })
  const result = page.getByRole('status').locator('strong')
  for (const width of [320, 390, 768, 1280]) {
    const start = requests.length
    await page.setViewportSize({ width, height: width === 320 ? 568 : 800 })
    await page.emulateMedia({ reducedMotion: width < 768 ? 'reduce' : 'no-preference' })
    await page.goto(origin + 'index.html')
    await disclosure.waitFor()
    assert(await disclosure.evaluate(el => el.getBoundingClientRect().bottom <= innerHeight))
    assert.equal(await page.locator('a,form,input,textarea,iframe').count(), 0)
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
      await options.last().click()
      assert.notEqual(await result.innerText(), initial)
      await options.first().click()
      assert.equal(await result.innerText(), initial)
      assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
      assert(await page.locator('button').evaluateAll(nodes => nodes.every(el => {
        const rect = el.getBoundingClientRect()
        return rect.height >= 44 && rect.left >= 0 && rect.right <= innerWidth
      })))
    }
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
