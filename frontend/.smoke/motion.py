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
    expect(desktop.get_by_role('button', name='Pause motion')).to_be_visible(timeout=8000)
    assert motion.evaluate('video => video.muted && !video.loop && video.duration < 5')
    if shots:
        Path(shots).mkdir(parents=True, exist_ok=True)
        desktop.screenshot(path=Path(shots) / 'Sangram cinematic homepage.png')
    desktop.get_by_role('button', name='Pause motion').click()
    expect(desktop.get_by_role('button', name='Resume motion')).to_be_visible()
    assert motion.evaluate('video => video.paused')
    desktop.get_by_role('button', name='Resume motion').click()
    expect(desktop.get_by_role('button', name='Replay motion')).to_be_visible(timeout=8000)
    desktop.get_by_role('button', name='Replay motion').click()
    expect(desktop.get_by_role('button', name='Pause motion')).to_be_visible()
    desktop.emulate_media(reduced_motion='reduce')
    expect(motion).to_have_count(0)

    for prefs in (
        {'viewport': {'width': 1440, 'height': 870}, 'reduced_motion': 'reduce'},
        {'viewport': {'width': 390, 'height': 844}, 'is_mobile': True},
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
    print('PASS: autoplay once, pause/resume/replay, reduced-motion changes, and zero video requests on mobile or reduced motion.')
