#!/usr/bin/env python3
"""End-to-end demo flow with a teacher tab and a student tab sharing the demo class:
free mode (clear a level -> fight wave 1), teacher mode (round -> deadline pay for tasks -> build -> class battle),
roster import + account cards + grades, and one-login-per-account."""
import os, json
from playwright.sync_api import sync_playwright

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, 'tools', 'shots'); os.makedirs(OUT, exist_ok=True)
URL = 'file://' + os.path.join(ROOT, 'index.html')
shot = lambda pg, n: pg.screenshot(path=os.path.join(OUT, 'flow-' + n + '.png'))

def check(cond, msg):
    print(('  ok  ' if cond else '  FAIL') + ' ' + msg)
    if not cond: check.fails += 1
check.fails = 0

with sync_playwright() as p:
    b = p.chromium.launch(); ctx = b.new_context(viewport={'width': 1400, 'height': 860})
    errs = []
    def watch(pg, tag):
        pg.on('console', lambda m: errs.append(tag + ' ' + m.type + ': ' + m.text) if m.type == 'error' else None)
        pg.on('pageerror', lambda e: errs.append(tag + ' PAGEERROR: ' + str(e)))
    S = ctx.new_page(); watch(S, 'S')
    S.goto(URL); S.wait_for_timeout(500); S.evaluate('localStorage.clear()'); S.reload(); S.wait_for_timeout(900)
    T = ctx.new_page(); watch(T, 'T'); T.goto(URL.replace('index.html', 'teacher.html')); T.wait_for_timeout(900)

    # ---- teacher signs in ----
    T.fill('#lgUser', 'admin'); T.fill('#lgPass', '8888'); T.wait_for_timeout(500)
    # demo mode keeps the captcha answer in this browser's storage; the test reads the newest one
    T.fill('#lgCap', T.evaluate("(()=>{const k=Object.keys(localStorage).find(x=>x.startsWith('arcade-academy.demo'));const c=JSON.parse(localStorage.getItem(k)).admin.sec.caps;const ks=Object.keys(c);return c[ks[ks.length-1]].a})()"))
    T.click('#lgT .bigBtn'); T.wait_for_timeout(900)
    check(T.evaluate("document.body.classList.contains('teacher')"), 'teacher signed in')
    bad = S.evaluate("__mc.NET.call('tlogin',{user:'admin',pass:'x'})")
    check(not bad['ok'], 'wrong teacher password rejected')

    # ---- student: wrong password, then sign in ----
    S.select_option('#lgSeat', '16'); S.fill('#lgPw', '9999'); S.click('#lgS .bigBtn'); S.wait_for_timeout(500)
    check('密碼不對' in S.inner_text('#lgErrS'), 'wrong student password rejected')
    S.fill('#lgPw', '1234'); S.click('#lgS .bigBtn'); S.wait_for_timeout(1200)
    check(S.evaluate("document.body.classList.contains('student')"), 'student signed in')
    S.evaluate('__mc.UI.closeModal()')
    kinds = S.evaluate("[...document.querySelectorAll('.ckgrp')].map(g=>g.className)")
    check(any('code' in k for k in kinds), 'mission shows 程式任務 group')

    # ---- free mode: clear level 1 -> fight wave 1 ----
    S.evaluate("""()=>{const L=__mc.LV.byId('topdown-1');const ws=__mc.UI.ws;Blockly.Events.disable();ws.clear();Blockly.serialization.workspaces.load(L.solution(),ws);Blockly.Events.enable();__mc.UI.compile(true);}""")
    S.wait_for_timeout(2500)
    check(S.evaluate("!!__mc.ACCT.prog('topdown-1')"), 'level 1 cleared')
    check(S.locator('#wTD').count() == 1 and '第 1 波' not in S.inner_text('#wTD'), 'one level is not enough for a wave (2 levels per wave)')
    S.evaluate("__mc.UI.closeModal()")
    S.evaluate("""()=>{const L=__mc.LV.byId('topdown-2');__mc.UI.loadLevel(L,true);const ws=__mc.UI.ws;Blockly.Events.disable();ws.clear();Blockly.serialization.workspaces.load(L.solution(),ws);Blockly.Events.enable();__mc.UI.compile(true);}""")
    S.wait_for_timeout(2500)
    check(S.evaluate("!!__mc.ACCT.prog('topdown-2')"), 'review level 2 cleared')
    check(S.locator('#wTD').count() == 1 and '第 1 波' in S.inner_text('#wTD'), 'win popup sends the student to wave 1')
    shot(S, '1-win')
    S.click('#wTD'); S.wait_for_timeout(600)
    r = S.evaluate("__mc.ACCT.call('place',{x:5,y:3,type:'archer'})")
    check(r['ok'], 'bought an archer tower')
    r = S.evaluate("__mc.ACCT.call('place',{x:6,y:4,type:'laser'})")
    check(not r['ok'] and '再過' in r['error'], 'laser still locked by progress: ' + r.get('error', ''))
    S.wait_for_timeout(400)
    S.click('#tdFight'); S.wait_for_timeout(1500)
    shot(S, '2-fight')
    S.click('[data-spd="4"]')
    S.wait_for_function("!__mc.TDUI.playing", timeout=60000)
    S.wait_for_timeout(500)
    shot(S, '3-wave-result')
    td = S.evaluate('__mc.ACCT.A.me.td')
    check(td['fought'] >= 1, 'wave 1 fought (result: wave %d, hp %d)' % (td['wave'], td['hp']))
    S.wait_for_selector('#abNext', timeout=5000)
    check(S.locator('#abReplay').count() == 1 and S.locator('#abStay').count() == 1, 'after the wave: choose next level / replay / stay')
    shot(S, '3b-after-battle')
    S.click('#abNext'); S.wait_for_timeout(600)
    if S.locator('#slGo').count(): S.click('#slGo'); S.wait_for_timeout(400)
    check(S.evaluate("__mc.UI.level && __mc.UI.level.id") == 'topdown-3', 'next level opened from the after-battle popup')

    # ---- before a level: class board ----
    S.evaluate("__mc.UI.startLevel(__mc.LV.byId('topdown-3'))"); S.wait_for_timeout(500)
    check(S.locator('#mbox .board .brow').count() >= 20, 'class tower-defence board shown before the level')
    shot(S, '4-board')
    S.click('#slGo'); S.wait_for_timeout(600)

    # ---- teacher mode round ----
    T.evaluate("__mc.TEACH.call('tset',{mode:'teacher'})"); T.wait_for_timeout(500)
    T.evaluate("__mc.TEACH.call('round',{op:'start',level:3,minutes:5,build:12})"); T.wait_for_timeout(500)
    try: S.wait_for_function("__mc.ACCT.phase() === 'code'", timeout=15000)  # free-mode students poll every 8 s
    except Exception: pass
    S.wait_for_timeout(800)
    check(S.evaluate("__mc.ACCT.phase()") == 'code', 'student sees the code phase')
    check(S.evaluate("__mc.UI.level && __mc.UI.level.id") == 'topdown-3' or S.locator('#slGo').count() == 1, 'student taken to the round level')
    if S.locator('#slGo').count(): S.click('#slGo'); S.wait_for_timeout(500)
    # partial work: the solution without playing -> only the program tasks get ticked
    S.evaluate("""()=>{const L=__mc.LV.byId('topdown-3');__mc.UI.loadLevel(L,true);const ws=__mc.UI.ws;Blockly.Events.disable();ws.clear();Blockly.serialization.workspaces.load(L.solution(),ws);Blockly.Events.enable();__mc.UI.compile(true);}""")
    S.wait_for_timeout(2000)
    shot(S, '5-code-phase')
    tk = S.evaluate("__mc.ACCT.A.me.tasks['topdown-3']")
    check(tk and tk['best'] == 3 and tk['total'] == 4, 'partial tasks reported (3 of 4: the block-layout task + 2 program tasks): %s' % tk)
    coins0 = S.evaluate('__mc.ACCT.coins()')
    T.wait_for_timeout(3500); shot(T, '6-teacher-code')
    T.evaluate("__mc.TEACH.call('round',{op:'settle',build:12})"); T.wait_for_timeout(500)
    S.wait_for_timeout(4000)
    pay = S.evaluate('__mc.ACCT.A.sess && __mc.ACCT.A.sess.pay')
    R = lambda x: int(x + 0.5)
    exp = R(R(R(25 * 1.18 * 0.6) * 1.5) * 3 / 4)
    check(pay and pay['done'] == 3 and pay['amt'] == exp, 'paid for 3/4 tasks: %s (expected %d)' % (pay, exp))
    check(S.evaluate('__mc.ACCT.coins()') == coins0 + exp, 'coins added at the deadline')
    shot(S, '7-deadline')
    S.evaluate('__mc.UI.closeModal()'); S.evaluate('__mc.TDUI.show(true)'); S.wait_for_timeout(400)
    S.evaluate("__mc.ACCT.call('place',{x:5,y:1,type:'archer'})"); S.wait_for_timeout(500)
    shot(S, '8-build')
    T.evaluate("__mc.TEACH.call('round',{op:'fight'})")
    S.wait_for_timeout(9000)
    check(S.evaluate('__mc.TDUI.playing') or S.evaluate("!!document.querySelector('.tdBig')"), 'class battle plays on the student screen')
    shot(S, '9-class-battle'); shot(T, '10-teacher-battle')
    res = T.evaluate("Object.keys(__mc.TEACH.T.data.sess.results||{}).length")
    check(res >= 15, 'server resolved the whole class: %d results' % res)
    S.wait_for_function("!__mc.TDUI.playing", timeout=90000)
    r = S.evaluate("__mc.ACCT.call('fight',{})")
    check(not r['ok'], 'students cannot start waves themselves in teacher mode')

    # ---- roster, cards, grades ----
    T.click('[data-tab="roster"]'); T.wait_for_timeout(300)
    T.fill('#rsTxt', '26,測試生\n27,第二位'); T.click('#rsGo'); T.wait_for_timeout(800)
    pw = T.evaluate("__mc.TEACH.T.data.students.find(s=>s.seat===26).pw")
    check(pw and len(pw) == 4, 'imported with a 4-digit password')
    T.click('#rsCards'); T.wait_for_timeout(1500)
    check(T.locator('.cardPrev img').count() == 2, 'A4 account cards: 2 pages for 27 students')
    shot(T, '11-cards'); T.evaluate('__mc.UI.closeModal()')
    T.click('[data-tab="grades"]'); T.wait_for_timeout(1500)
    check(T.locator('.grades tbody tr').count() == 27, 'grades table lists every student')
    shot(T, '12-grades')
    T.click('[data-tab="live"]'); T.wait_for_timeout(300)

    # ---- new student logs in with the card password; same account elsewhere kicks the first one ----
    S2 = ctx.new_page(); watch(S2, 'S2'); S2.goto(URL); S2.wait_for_timeout(1000); S2.evaluate("document.body.classList.contains('login')||__mc.LOGIN.logout()"); S2.wait_for_timeout(600)
    S2.select_option('#lgSeat', '26'); S2.fill('#lgPw', pw); S2.click('#lgS .bigBtn'); S2.wait_for_timeout(1200)
    check(S2.evaluate("document.body.classList.contains('student')"), 'imported student signs in with the card password: ' + (S2.inner_text('#lgErrS') if S2.locator('#lgErrS').count() else '') + ' cls=' + (S2.evaluate("document.getElementById('lgCls')&&document.getElementById('lgCls').value") or ''))
    S3 = ctx.new_page(); watch(S3, 'S3'); S3.goto(URL); S3.wait_for_timeout(1000); S3.evaluate("document.body.classList.contains('login')||__mc.LOGIN.logout()"); S3.wait_for_timeout(600)
    S3.select_option('#lgSeat', '26'); S3.fill('#lgPw', pw); S3.click('#lgS .bigBtn'); S3.wait_for_timeout(1200)
    r = S2.evaluate("__mc.ACCT.call('sync')"); S2.wait_for_timeout(800)
    check(not r['ok'] and S2.evaluate("document.body.classList.contains('login')"), 'first login is signed out after signing in elsewhere')

    print('fails:', check.fails)
    print('\n'.join(e for e in errs[:20] if 'favicon' not in e) or 'no console errors')
    b.close()
