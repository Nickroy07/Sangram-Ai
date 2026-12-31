// Browser tests run only from the isolated, mocked fixture in arena.html.
const $ = s => document.querySelector(s)
const assert = (ok, message) => { if (!ok) throw Error(message) }
async function wait(selector, test=()=>true) {
  for (let n=0; n<150; n++) {
    const el = $(selector)
    if (el && test(el)) return el
    await delay(60)
  }
  throw Error('Timed out at ' + selector + ' on ' + location.pathname)
}
async function click(s) {
  const el = await wait(s, e => !e.disabled && e.offsetWidth)
  el.click()
  await delay(45)
}
async function set(s, value) {
  const el = await wait(s)
  Object.getOwnPropertyDescriptor(Object.getPrototypeOf(el),'value').set.call(el,value)
  el.dispatchEvent(new Event(el.tagName === 'SELECT' ? 'change' : 'input',{bubbles:true}))
  await delay(35)
}
function fits() {
  assert(document.documentElement.scrollWidth <= innerWidth && document.body.scrollWidth <= innerWidth, 'page overflow')
  document.querySelectorAll('.aw-model select,.aw-actions button,.aw-radio,.aw-top,.aw-question').forEach(el => {
    const r = el.getBoundingClientRect()
    assert(r.left >= -1 && r.right <= innerWidth+1 && r.height > 0, 'clipped ' + el.className)
    if (el.tagName === 'SELECT') {
      const style = getComputedStyle(el)
      const canvas = document.createElement('canvas').getContext('2d')
      canvas.font = style.fontWeight + ' ' + style.fontSize + ' ' + style.fontFamily
      const space = r.width - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight)
      for (const opt of el.options) assert(canvas.measureText(opt.text).width <= space+1, 'clipped ' + opt.text)
    }
  })
}
const go = '.aw-workspace button[type=submit]'
const a = '#debate-model-a', b = '#debate-model-b'
const q = '#prompt-input', c = '#context-input'
const sample = 'Should Luma open a library or a community garden?'
const details = 'Residents can fund one project. Both sites are accessible.'
function shortcut(mod) {
  $(q).dispatchEvent(new KeyboardEvent('keydown',{bubbles:true,cancelable:true,key:'Enter',[mod]:true}))
}
async function run() {
  if (scenario === 'dashboard') { await wait('.dashboard-home-view'); return }
  if (scenario === 'unavailable') {
    for (let step=0; step<3; step++) await click('.aw-setup button[type=submit]')
    await wait('.aw-workspace .aw-status')
    assert(saves === 1 && $(go).disabled,'blocked onboarding or unsafe submit')
    return
  }
  if (scenario === 'auth') {
    await set('input[type=email]','asha@example.org')
    await set('input[type=password]','fictional-test-only')
    await click('form button[type=submit]')
    await set('#verification-code','123456')
    await click('.verify-form button[type=submit]')
  }
  if (scenario === 'onboarding' || scenario === 'auth') {
    await wait('.aw-setup input')
    fits()
    if (scenario === 'onboarding') return
    await click('.aw-setup button[type=submit]')
    await wait(a)
    fits()
    await click('.aw-setup button[type=submit]')
    await wait('.aw-radio')
    fits()
    await click('.aw-setup button[type=submit]')
    await wait(a)
    assert(saves === 1 && location.pathname === '/app/arena/new' && !location.search && location.hash === '#draft', 'deep link or onboarding')
  }
  await wait(q)
  if (['offline','empty','provider','duplicate','paid','missing','nokey'].includes(scenario)) {
    await set(q,sample)
    await wait('.aw-status button')
    assert($(go).disabled && !$(a),'invalid catalog accepted')
    await click('.aw-status button')
    await wait(a)
    assert($(q).value === sample && !$(go).disabled,'catalog retry')
    return
  }
  if (scenario === 'loading') assert($(go).disabled && $('.aw-status'),'loading')
  await wait(a)
  fits()
  if (scenario === 'saved') {
    assert($(a).value === 'nemotron_lightning' && $('#debate-lens-a').value === 'visionary','preferences lost')
    return
  }
  if (scenario === 'finished') {
    assert(location.pathname === '/app' && !saves,'repeated onboarding')
    return
  }
  if (scenario === 'auth' || scenario === 'deep') {
    assert($(q).value === sample && $(c).value === details && $(a).value === 'nemotron_lightning' &&
      $(b).value === 'gemma' && $('#debate-lens-a').value === 'skeptic','lost draft')
    return
  }
  if (scenario === 'new') {
    const pair = [$(a).value, $(b).value]
    await click('.aw-examples [aria-expanded="false"]')
    await click('.aw-categories button:last-child')
    const question = $('.aw-suggestions button span').textContent
    await click('.aw-suggestions button')
    assert($(q).value === question && document.activeElement === $(q), 'suggestion did not fill and focus question')
    assert(!posts.length && $(a).value === pair[0] && $(b).value === pair[1], 'suggestion submitted or changed models')
    return
  }
  if (scenario === 'arena') return
  if (scenario === 'resize') {
    await set(q,sample)
    await set(a,'nemotron_lightning')
    await wait('#dashboard-menu-toggle',el => innerWidth === 390 && el.offsetWidth)
    fits()
    assert($(a).value === 'nemotron_lightning' && $(q).value === sample,'resize reset')
    await click('#dashboard-menu-toggle')
    await wait('#dashboard-close-menu', el => document.activeElement === el)
    window.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape'}))
    await wait('#dashboard-menu-toggle', el => document.activeElement === el)
    assert(document.activeElement.id === 'dashboard-menu-toggle' && !$('.aw-open'),'focus return')
    return
  }
  await set(q,sample)
  if (scenario === 'example') return
  if (scenario === 'quota') { await click(go); await wait('.aw-warning'); fits(); return }
  for (const id of [a,b]) {
    for (const value of [id === a ? 'nemotron_lightning':'gemma', id === a ? 'gemma':'nemotron_lightning']) {
      await set(id,value)
      assert($(id).value === value && $(a).value !== $(b).value,'duplicate model')
    }
  }
  for (const n of [9,10,1000,1001]) {
    await set(q, '  '+'🙂'.repeat(n)+'  ')
    assert($(go).disabled === (n===9 || n===1001), 'question '+n)
  }
  await set(q,sample)
  await click('.aw-add')
  await set(c,'🙂'.repeat(3999)+'\n ')
  await click('.aw-add')
  assert($(go).disabled && !$('#aw-context-count').hidden,'hidden overlong context')
  await click('.aw-add')
  await set(c,'🙂'.repeat(3999)+'\n')
  assert(!$(go).disabled,'4000 context')
  await set(c,details)
  await click('.aw-add')
  await set(b,'gemma')
  fits()
  if (scenario === 'success') {
    await click(go)
    await wait('.aw-main', () => location.pathname === '/app/arena/test-result')
    assert(posts.length === 1,'result handoff')
    return
  }
  shortcut('ctrlKey')
  $(go).click()
  $(go).click()
  await wait('.aw-warning')
  assert(posts.length === 1 && $(q).value === sample && $(c).value === details && $(a).value === 'nemotron_lightning','draft or double submit')
  assert(posts[0].context === details && posts[0].modelB === 'gemma','hidden context or pair')
  shortcut('metaKey')
  await delay(350)
  await wait('.aw-warning')
  assert(posts.length === 2 && posts[0].clientBattleId === posts[1].clientBattleId,'idempotent retry')
}
if (scenario !== 'manual') run().then(() => parent.postMessage('PASS',location.origin),
  e => parent.postMessage('FAIL '+e.message,location.origin))
