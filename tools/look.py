#!/usr/bin/env python3
"""Screenshots of the block look: Sprites flyout, a full solution, and the JavaScript view."""
import os, sys
from playwright.sync_api import sync_playwright
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, 'tools', 'shots'); os.makedirs(OUT, exist_ok=True)
lid = sys.argv[1] if len(sys.argv) > 1 else 'topdown-5'
with sync_playwright() as p:
    b = p.chromium.launch(); pg = b.new_page(viewport={'width': 1400, 'height': 860}, device_scale_factor=1)
    errs = []; pg.on('pageerror', lambda e: errs.append(str(e))); pg.on('console', lambda m: errs.append(m.type + ' ' + m.text) if m.type in ('error', 'warning') else None)
    pg.goto('file://' + ROOT + '/index.html'); pg.wait_for_timeout(600); pg.evaluate("localStorage.clear()"); pg.reload(); pg.wait_for_timeout(900)
    pg.select_option('#lgSeat', '22'); pg.fill('#lgPw', '1234'); pg.click('#lgS .bigBtn'); pg.wait_for_timeout(900); pg.evaluate("__mc.UI.closeModal()")
    pg.evaluate("""id=>{const L=__mc.LV.byId(id);__mc.UI.loadLevel(L,true);const ws=__mc.UI.ws;Blockly.Events.disable();ws.clear();
      Blockly.serialization.workspaces.load(L.solution(),ws);Blockly.Events.enable();ws.cleanUp();__mc.UI.compile(true);}""", lid)
    pg.wait_for_timeout(800)
    pg.screenshot(path=OUT + '/look_ws.png')
    pg.click('#sprites'); pg.wait_for_timeout(600); pg.screenshot(path=OUT + '/look_flyout.png')
    pg.mouse.click(1200, 700); pg.wait_for_timeout(200)
    pg.evaluate('''()=>{const L=__mc.LV.byId('platform-8');}''')
    for cat in ['controller', 'scene', 'info', 'loops', 'logic', 'game']:
        if pg.locator('#' + cat).count():
            pg.click('#' + cat); pg.wait_for_timeout(400); pg.screenshot(path=OUT + '/look_' + cat + '.png'); pg.mouse.click(1200, 700); pg.wait_for_timeout(150)
    print('\n'.join(errs) or 'no console errors')
    b.close()
