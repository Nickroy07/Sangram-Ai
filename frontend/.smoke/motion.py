"""Browser checks for hero playback, reduced motion, and mobile data use."""
import os
from pathlib import Path
from playwright.sync_api import sync_playwright, expect

base = os.environ.get('SANGRAM_URL', 'http://127.0.0.1:4173')
shots = os.environ.get('SANGRAM_MOTION_SCREENSHOTS')

with sync_playwright() as p:
    browser = p.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH'), headless=True)
    desktop = browser.new_page(viewport={'width': 1440, 'height': 870})
    desktop.route('http://localhost:8000/**', lambda route: route.abort())
    desktop.route('https://accounts.google.com/**', lambda route: route.abort())
    desktop.goto(base + '/home')
    motion = desktop.locator('.studio-hero-motion-video')
    expect(motion).to_be_visible(timeout=8000)
    assert motion.evaluate('video => video.muted && video.loop && video.playsInline')
    expect(desktop.locator('.sg-glitter')).to_be_visible()
    desktop.mouse.move(820, 350)
    desktop.mouse.move(1030, 390, steps=8)
    expect(desktop.locator('.sg-launch .studio-primary')).to_be_in_viewport()
    expect(desktop.locator('#examples')).not_to_be_in_viewport(ratio=0.1)
    if shots:
        Path(shots).mkdir(parents=True, exist_ok=True)
        desktop.screenshot(path=Path(shots) / 'Sangram cinematic homepage.png')
    desktop.locator('.sg-launch a[href="#examples"]').click()
    expect(desktop.get_by_role('heading', name='What changes the answer?')).to_be_in_viewport()
    desktop.wait_for_function("document.querySelector('video').paused")
    desktop.evaluate('window.scrollTo(0, 0)')
    desktop.wait_for_function("!document.querySelector('video').paused")
    desktop.emulate_media(reduced_motion='reduce')
    expect(motion).to_have_count(0)
    expect(desktop.locator('.studio-hero-motion canvas')).to_have_count(0)

    for prefs in (
        {'viewport': {'width': 1440, 'height': 870}, 'reduced_motion': 'reduce'},
        {'viewport': {'width': 390, 'height': 844}, 'is_mobile': True, 'reduced_motion': 'reduce'},
    ):
        page = browser.new_page(**prefs)
        media_requests = []
        page.on('request', lambda req: media_requests.append(req.url) if 'sangram-hero-motion.' in req.url else None)
        page.route('http://localhost:8000/**', lambda route: route.abort())
        page.route('https://accounts.google.com/**', lambda route: route.abort())
        page.goto(base + '/home')
        expect(page.locator('.studio-hero-motion-poster img')).to_be_visible()
        expect(page.locator('.studio-hero-motion-video')).to_have_count(0)
        assert not media_requests, media_requests
    print('PASS: hero actions, example jump, playback on visibility, and reduced motion on desktop and mobile.')
