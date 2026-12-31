import json
import os
from pathlib import Path
from playwright.sync_api import sync_playwright, expect

base = os.environ.get('SANGRAM_URL', 'http://127.0.0.1:4173')
snap = Path(os.environ.get('SANGRAM_SCREENSHOTS_DIR', '/tmp/sangram-studio-screenshots'))
snap.mkdir(exist_ok=True)
models = [
    {'id':'alpha','name':'Alpha','provider':'Test provider A','is_available':True},
    {'id':'beta','name':'Beta','provider':'Test provider B','is_available':True},
    {'id':'gamma','name':'Gamma','provider':'Test provider C','is_available':False},
]
archetypes = [{'id':'a','name':'Builder','lens':'Execution'}, {'id':'b','name':'Reviewer','lens':'Trade-offs'}]
events = [
    ('battle.stage',{'round':1}),
    ('battle.message.start',{'messageId':'first','stageLabel':'Opening','speaker':'a','modelId':'alpha'}),
    ('battle.message.chunk',{'messageId':'first','delta':'Start with the smallest option.'}),
    ('battle.message.done',{'messageId':'first','challenges':None}),
    ('battle.final',{'finalAnswer':'Use a modular monolith.', 'insights':[], 'agreement':{'score':0,'note':'Review constraints'}}),
    ('battle.done',{}),
]
sse=''.join(f'event: {name}\ndata: {json.dumps(data)}\n\n' for name,data in events)
payloads=[]
page_errors=[]
def mock(route):
    req=route.request
    path=req.url.split('localhost:8000',1)[-1].split('?',1)[0]
    headers={'access-control-allow-origin':base,'access-control-allow-credentials':'true','access-control-allow-headers':'content-type,authorization','access-control-allow-methods':'GET,POST,OPTIONS'}
    if req.method=='OPTIONS':
        return route.fulfill(status=204,headers=headers)
    status=200
    data=None
    if path=='/api/users/me/profile':
        data={'name':'Test User','tier':'free','email':'test@example.invalid'}
    elif path=='/api/models':
        data=models
    elif path=='/api/archetypes':
        data=archetypes
    elif path=='/api/billing/plans':
        data=[]
    elif path=='/api/battles':
        if req.method=='POST':
            payloads.append(req.post_data_json)
            data={'battleId':'mock-battle'}
        else:
            data={'items':[],'total':0}
    elif path=='/api/battles/mock-battle':
        data={'id':'mock-battle','status':'running','question':'When should a startup split into microservices?','messages':[],'roundSummaries':[], 'fighters':[{'modelId':'alpha','name':'Alpha'},{'modelId':'beta','name':'Beta'}]}
    elif path=='/api/battles/mock-battle/events':
        return route.fulfill(status=200,headers=headers,content_type='text/event-stream',body=sse)
    elif path=='/api/saved':
        if req.method=='POST':
            payloads.append(req.post_data_json)
            data={'id':'saved'}
        else:
            data={'items':[]}
    else:
        data={}
    route.fulfill(status=status,headers=headers,json=data)

def setup(ctx):
    ctx.route('http://localhost:8000/**',mock)
    ctx.route('https://accounts.google.com/**',lambda route: route.abort())
def no_horizontal(page):
    w=page.evaluate('({client: document.documentElement.clientWidth, body: document.body.scrollWidth, root: document.documentElement.scrollWidth})')
    assert max(w['body'],w['root']) <= w['client']+1,w

with sync_playwright() as p:
    browser=p.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH'), headless=True, args=['--no-sandbox'])
    desktop=browser.new_context(viewport={'width':1440,'height':960})
    setup(desktop)
    page=desktop.new_page()
    page.on('pageerror',lambda e:page_errors.append(str(e)))
    page.goto(base+'/')
    expect(page.get_by_role('heading',name='Sign in')).to_be_visible()
    expect(page.get_by_label('Email',exact=True)).to_be_visible()
    page.wait_for_timeout(850)
    page.screenshot(path=snap/'Sangram sign-in.png')
    page.goto(base+'/home')
    expect(page.locator('.sg-launch .studio-primary')).to_be_in_viewport()
    expect(page.locator('#examples')).not_to_be_in_viewport(ratio=0.1)
    page.locator('.sg-launch a[href="#examples"]').click()
    expect(page.get_by_role('heading', name='What changes the answer?')).to_be_in_viewport()
    expect(page.get_by_role('button',name='Engineering')).to_have_attribute('aria-pressed','true')
    page.get_by_role('button',name='Research').click()
    expect(page.get_by_text('Is agreement between AI models enough to trust an answer?', exact=True)).to_be_visible()
    expect(page.get_by_test_id('studio-example')).to_contain_text('Use agreement to shortlist ideas.')
    page.get_by_role('button',name='Consequential decision').click()
    expect(page.get_by_test_id('studio-example')).to_contain_text('Verify the key claims before deciding.')
    expect(page.get_by_role('button',name='Consequential decision')).to_have_attribute('aria-pressed','true')
    expect(page.get_by_role('button',name='Research')).to_have_attribute('aria-pressed','true')
    page.wait_for_timeout(850)
    no_horizontal(page)
    page.screenshot(path=snap/'Sangram homepage.png')
    page.get_by_role('link',name='Start a debate').click()
    expect(page.get_by_role('heading',name='What should the models debate?')).to_be_visible()
    run=page.get_by_role('button',name='Start debate')
    expect(run).to_be_disabled()
    expect(page.get_by_label('Model',exact=True).first).to_have_value('alpha')
    expect(page.get_by_label('Model',exact=True).nth(1)).to_have_value('beta')
    assert page.locator('#debate-model-a option[value=beta]').is_disabled()
    assert page.locator('#debate-model-b option[value=gamma]').is_disabled()
    page.get_by_role('button',name='Engineering').click()
    expect(page.get_by_role('textbox',name='Debate question')).to_have_value('When should a startup split into microservices?')
    expect(run).to_be_enabled()
    page.get_by_text('Add context',exact=False).click()
    page.get_by_label('Supporting context').fill('Context for the smoke test.')
    no_horizontal(page)
    page.screenshot(path=snap/'Sangram debate composer.png')
    page.get_by_role('textbox',name='Debate question').press('Control+Enter')
    expect(page.get_by_role('heading', name='When should a startup split into microservices?')).to_be_visible()
    expect(page.get_by_role('status').filter(has_text='Complete')).to_be_visible()
    expect(page.get_by_text('Use a modular monolith.')).to_be_visible()
    expect(page.get_by_text('Start with the smallest option.')).to_be_visible()
    page.get_by_role('button',name='2. Counterarguments').click()
    expect(page.get_by_role('button',name='2. Counterarguments')).to_have_attribute('aria-pressed','true')
    expect(page.get_by_text('No responses were recorded for this round.')).to_be_visible()
    page.get_by_role('button',name='Save answer').click()
    expect(page.get_by_role('button',name='Saved')).to_be_disabled()
    assert payloads[0] == {'question':'When should a startup split into microservices?','modelA':'alpha','modelB':'beta','archetypeA':'a','archetypeB':'b','context':'Context for the smoke test.'},payloads
    assert payloads[1]['battleId']=='mock-battle',payloads

    phone=browser.new_context(viewport={'width':390,'height':844},is_mobile=True,device_scale_factor=1,has_touch=True,reduced_motion='reduce')
    setup(phone)
    mobile=phone.new_page()
    mobile.on('pageerror',lambda e:page_errors.append(str(e)))
    mobile.goto(base+'/home')
    expect(mobile.locator('.sg-launch .studio-primary')).to_be_in_viewport()
    expect(mobile.locator('#examples')).not_to_be_in_viewport(ratio=0.1)
    mobile.locator('.sg-launch a[href="#examples"]').click()
    expect(mobile.get_by_role('heading', name='What changes the answer?')).to_be_in_viewport()
    no_horizontal(mobile)
    assert mobile.locator('.studio-decision-track').first.evaluate("el => parseFloat(getComputedStyle(el).animationDuration) < 0.01")
    mobile.screenshot(path=snap/'Sangram mobile Decision Lab.png',full_page=False)
    mobile.get_by_role('button',name='Toggle navigation menu').click()
    expect(mobile.get_by_role('link',name='Open Arena').filter(visible=True)).to_be_visible()
    mobile.get_by_role('link',name='Open Arena').filter(visible=True).click()
    expect(mobile.get_by_label('Model',exact=True).first).to_have_value('alpha')
    no_horizontal(mobile)
    expect(mobile.get_by_role('link',name='History')).to_be_hidden()
    mobile.get_by_role('button',name='Open navigation menu').click()
    expect(mobile.get_by_role('link',name='History')).to_be_visible()
    mobile.keyboard.press('Escape')
    expect(mobile.get_by_role('link',name='History')).to_be_hidden()
    mobile.screenshot(path=snap/'Sangram mobile Arena.png',full_page=True)
    auth_context = browser.new_context()
    setup(auth_context)
    signed_in = [False]
    def auth_mock(route):
        headers = {'access-control-allow-origin':base,'access-control-allow-credentials':'true','access-control-allow-headers':'content-type,authorization','access-control-allow-methods':'GET,POST,OPTIONS'}
        if route.request.method == 'OPTIONS':
            return route.fulfill(status=204,headers=headers)
        if '/api/auth/login' in route.request.url:
            signed_in[0] = True
            return route.fulfill(status=200,headers=headers,json={})
        if '/api/auth/refresh' in route.request.url or not signed_in[0]:
            return route.fulfill(status=401,headers=headers,json={'message':'Sign in required'})
        return mock(route)
    auth_context.route('http://localhost:8000/api/users/me/profile',auth_mock)
    auth_context.route('http://localhost:8000/api/auth/refresh',auth_mock)
    auth_context.route('http://localhost:8000/api/auth/login',auth_mock)
    visitor = auth_context.new_page()
    visitor.on('pageerror',lambda e:page_errors.append(str(e)))
    visitor.goto(base+'/app/arena/new?m1=beta')
    expect(visitor.get_by_role('heading',name='Sign in')).to_be_visible()
    visitor.get_by_label('Email',exact=True).fill('test@example.invalid')
    visitor.get_by_label('Password',exact=True).fill('example-password')
    visitor.get_by_role('button',name='Sign in',exact=True).click()
    expect(visitor).to_have_url(base+'/app/arena/new?m1=beta')
    expect(visitor.get_by_label('Model',exact=True).first).to_have_value('beta')
    assert not page_errors,page_errors
    decision = desktop.new_page()
    decision.on('pageerror',lambda e:page_errors.append(str(e)))
    decision.goto(base+'/home')
    expect(decision.get_by_role('status').filter(has_text='Start with a modular monolith.')).to_be_visible()
    decision.get_by_role('button',name='Independent teams').focus()
    decision.keyboard.press('Enter')
    expect(decision.get_by_role('status').filter(has_text='Extract one independently deployed service.')).to_be_visible()
    expect(decision.get_by_role('button',name='Independent teams')).to_be_focused()
    no_horizontal(decision)
    decision.wait_for_timeout(850)
    decision.screenshot(path=snap/'Sangram Decision Lab.png')
    decision.get_by_role('link',name='Try this question').click()
    expect(decision.get_by_role('textbox',name='Debate question')).to_have_value('When should a startup split into microservices?')
    expect(decision.get_by_label('Supporting context')).to_be_visible()
    expect(decision.get_by_label('Supporting context')).to_have_value('Two teams own separate product domains, need independent releases, and can operate their own services.')
    assert 'mock-battle' not in decision.url
    live = desktop.new_page()
    live.on('pageerror',lambda e:page_errors.append(str(e)))
    live.add_init_script('''
      window.EventSource = class extends EventTarget {
        constructor() { super(); window.demoStream = this }
        close() {}
      }
      window.demoStage = round => demoStream.dispatchEvent(new MessageEvent('battle.stage', { data: JSON.stringify({round}) }));
    ''')
    live.goto(base+'/app/arena/mock-battle')
    follow = live.get_by_role('button',name='Follow live')
    expect(follow).to_have_attribute('aria-pressed','true')
    live.evaluate('demoStage(2)')
    expect(live.get_by_role('button', name='2. Counterarguments')).to_have_attribute('aria-pressed','true')
    live.get_by_role('button', name='1. Opening').click()
    expect(follow).to_have_attribute('aria-pressed','false')
    live.evaluate('demoStage(3)')
    expect(live.get_by_text('Live: round 3')).to_be_visible()
    expect(live.get_by_role('button', name='1. Opening')).to_have_attribute('aria-pressed','true')
    follow.click()
    expect(live.get_by_role('button', name='3. Rebuttals')).to_have_attribute('aria-pressed','true')
    expect(follow).to_have_attribute('aria-pressed','true')
    assert not page_errors,page_errors
    print('PASS: Decision Lab assumption toggle, keyboard and focus, prompt/context handoff, responsive layout, reduced motion, Arena selectors, request payload, SSE, follow live, save, mobile navigation, and sign-in return; mocked API.')
