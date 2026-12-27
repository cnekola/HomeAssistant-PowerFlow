"""Rendert tools/demo.html nach images/powerflow-card.png (braucht playwright)."""
import pathlib
from playwright.sync_api import sync_playwright

root = pathlib.Path(__file__).resolve().parent.parent
with sync_playwright() as p:
    browser = p.chromium.launch()
    page = browser.new_page(viewport={'width': 672, 'height': 300}, device_scale_factor=2)
    errors = []
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.goto((root / 'tools' / 'demo.html').as_uri())
    page.wait_for_timeout(1500)
    page.screenshot(path=str(root / 'images' / 'powerflow-card.png'), full_page=True)
    browser.close()
    if errors:
        raise SystemExit(errors)
