#!/usr/bin/env python3
"""Place a tower by clicking the map (confirm popup), cancel once, confirm once, then sell it for 80%."""
import os
from playwright.sync_api import sync_playwright
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
fails = 0
def check(ok, msg):
    global fails; fails += 0 if ok else 1; print('OK  ' if ok else 'FAIL', msg)
with sync_playwright() as p:
    b = p.chromium.launch(args=['--use-gl=swiftshader', '--enable-unsafe-swiftshader']); pg = b.new_page(viewport={'width': 1400, 'height': 860})
    pg.goto('file://' + os.path.join(ROOT, 'index.html') + '#reset=1'); pg.wait_for_timeout(800)
    pg.evaluate("localStorage.clear()"); pg.reload(); pg.wait_for_timeout(1400)
    pg.select_option('#lgSeat', '20'); pg.fill('#lgPw', '1234'); pg.click('#lgS .bigBtn'); pg.wait_for_timeout(900)
    pg.evaluate("__mc.UI.closeModal()")
    pg.evaluate("__mc.TDUI.show(true)"); pg.wait_for_timeout(1500)
    c0 = pg.evaluate("__mc.ACCT.coins()"); n0 = pg.evaluate("__mc.ACCT.A.me.td.towers.length")
    canvas = '#td3d' if pg.locator('#td3d').is_visible() else '#tdCv'
    box = pg.locator(canvas).bounding_box()
    def try_place():
        if 'on' not in (pg.get_attribute('[data-pick="archer"]', 'class') or ''): pg.click('[data-pick="archer"]'); pg.wait_for_timeout(200)
        for fy in (0.3, 0.5, 0.7, 0.4, 0.6):
            for fx in (0.2, 0.35, 0.5, 0.65, 0.8):
                pg.mouse.click(box['x'] + box['width'] * fx, box['y'] + box['height'] * fy); pg.wait_for_timeout(150)
                if pg.locator('.placeBubble').count(): return True
        return False
    check(try_place(), 'clicking grass opens the confirm popup')
    check(pg.evaluate("!document.querySelector('#modal:not(.hidden)')"), 'no dark full-screen overlay')
    pg.screenshot(path=os.path.join(ROOT, 'tools/shots/td-confirm.png'))
    check(pg.evaluate("__mc.ACCT.A.me.td.towers.length") == n0, 'nothing placed before confirming')
    pg.click('.pbNo'); pg.wait_for_timeout(300)
    check(pg.evaluate("__mc.ACCT.A.me.td.towers.length") == n0 and pg.evaluate("__mc.ACCT.coins()") == c0, 'cancel places nothing, costs nothing')
    check('on' in (pg.get_attribute('[data-pick="archer"]', 'class') or ''), 'after cancel the tower stays picked to try another spot'); check(try_place(), 'confirm popup again'); pg.click('.pbYes'); pg.wait_for_timeout(700)
    t = pg.evaluate("__mc.ACCT.A.me.td.towers.slice(-1)[0]")
    check(pg.evaluate("__mc.ACCT.A.me.td.towers.length") == n0 + 1 and t['type'] == 'archer', 'tower placed after confirm')
    c1 = pg.evaluate("__mc.ACCT.coins()")
    r = pg.evaluate("t=>{const tw=__mc.ACCT.A.me.td.towers.find(x=>x.id===t);return __mc.ACCT.call('upgrade',{tid:t,b:'A'})}", t['id']); pg.wait_for_timeout(400)
    t = pg.evaluate("id=>__mc.ACCT.A.me.td.towers.find(x=>x.id===id)", t['id']); c2 = pg.evaluate("__mc.ACCT.coins()")
    r = pg.evaluate("id=>__mc.ACCT.call('sell',{tid:id})", t['id']); pg.wait_for_timeout(400)
    got = pg.evaluate("__mc.ACCT.coins()") - c2
    check(got == int(t['spent'] * 0.8), 'sell refunds 80%%: spent %d -> got %d' % (t['spent'], got))
    print('fails:', fails); b.close()
