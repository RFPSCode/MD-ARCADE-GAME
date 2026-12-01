#!/usr/bin/env python3
"""Headless check: load index.html, report console errors, take screenshots. Usage: shot.py [hash] [w,h]"""
import os, sys
from playwright.sync_api import sync_playwright

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, 'tools', 'shots'); os.makedirs(OUT, exist_ok=True)
hsh = sys.argv[1] if len(sys.argv) > 1 else 'reset=1'
w, h = (int(x) for x in (sys.argv[2] if len(sys.argv) > 2 else '1400,860').split(','))

with sync_playwright() as p:
    b = p.chromium.launch()
    pg = b.new_page(viewport={'width': w, 'height': h})
    errs = []
    pg.on('console', lambda m: errs.append(m.type + ': ' + m.text) if m.type in ('error', 'warning') else None)
    pg.on('pageerror', lambda e: errs.append('PAGEERROR: ' + str(e)))
    pg.goto('file://' + os.path.join(ROOT, 'index.html') + '#' + hsh)
    pg.wait_for_timeout(1500)
    pg.screenshot(path=os.path.join(OUT, 'intro.png'))
    pg.evaluate("document.querySelector('[data-close]') && document.querySelector('[data-close]').click()")
    pg.wait_for_timeout(500)
    pg.screenshot(path=os.path.join(OUT, 'main.png'))
    print('\n'.join(errs) or 'no console errors')
    b.close()
