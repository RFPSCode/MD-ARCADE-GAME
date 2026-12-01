#!/usr/bin/env python3
"""Screenshot the tower-defence map of every track (build phase + mid-battle) with towers of every type."""
import os, sys
from playwright.sync_api import sync_playwright
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
URL = 'file://' + os.path.join(ROOT, 'index.html')
tracks = sys.argv[1:] or ['topdown', 'shooter', 'sideshoot', 'platform']
with sync_playwright() as p:
    b = p.chromium.launch(args=['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'])
    ctx = b.new_context(viewport={'width': 1400, 'height': 860})
    errs = []
    S = ctx.new_page(); S.on('pageerror', lambda e: errs.append('S ' + str(e)))
    S.goto(URL); S.wait_for_timeout(500); S.evaluate('localStorage.clear()'); S.reload(); S.wait_for_timeout(1200)
    T = ctx.new_page(); T.on('pageerror', lambda e: errs.append('T ' + str(e))); T.goto(URL.replace('index.html', 'teacher.html')); T.wait_for_timeout(1000)
    T.fill('#lgUser', 'admin'); T.fill('#lgPass', '8888'); T.wait_for_timeout(500)
    # demo mode keeps the captcha answer in this browser's storage; the test reads the newest one
    T.fill('#lgCap', T.evaluate("(()=>{const k=Object.keys(localStorage).find(x=>x.startsWith('arcade-academy.demo'));const c=JSON.parse(localStorage.getItem(k)).admin.sec.caps;const ks=Object.keys(c);return c[ks[ks.length-1]].a})()"))
    T.click('#lgT .bigBtn'); T.wait_for_timeout(900)
    S.select_option('#lgSeat', '20'); S.fill('#lgPw', '1234'); S.click('#lgS .bigBtn'); S.wait_for_timeout(1200); S.evaluate('__mc.UI.closeModal()')
    for tr in tracks:
        T.evaluate("t=>__mc.TEACH.call('tset',{track:t})", tr); T.wait_for_timeout(400)
        S.evaluate("__mc.ACCT.call('sync')"); S.wait_for_timeout(600)
        for k in range(1, 21): S.evaluate("([t,k])=>__mc.ACCT.call('clear',{level:t+'-'+k,total:2})", [tr, k])
        S.wait_for_timeout(300)
        # place one of each tower next to the path
        S.evaluate("""t=>{const M=__mc.TDD.map(t),types=__mc.TDD.TOWER_ORDER,spots=[];
          for(let y=0;y<12;y++)for(let x=0;x<20;x++){if(!M.buildable(x,y))continue;let n=0;for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++)if(M.PATH.has((x+dx)+','+(y+dy)))n++;if(n>=2)spots.push([x,y,n])}
          spots.sort((a,b)=>b[2]-a[2]||((a[0]*7+a[1]*3)%11)-((b[0]*7+b[1]*3)%11));
          const used=[];let i=0;
          for(const [x,y] of spots){if(i>=types.length*2)break;if(used.some(([a,b])=>Math.abs(a-x)+Math.abs(b-y)<3))continue;used.push([x,y]);__mc.ACCT.call('place',{x,y,type:types[i%types.length]});i++}}""", tr)
        S.wait_for_timeout(800)
        S.evaluate("""async()=>{const A=__mc.ACCT.A;let i=0;for(const t of A.me.td.towers.slice(0,10)){await __mc.ACCT.call('upgrade',{tid:t.id,b:(i++%2)?'B':'A'});await __mc.ACCT.call('upgrade',{tid:t.id});}}""")
        S.wait_for_timeout(500)
        S.evaluate('__mc.TDUI.show(true)'); S.wait_for_timeout(2500)
        S.screenshot(path=os.path.join(ROOT, 'tools/shots/map-%s-build.png' % tr))
        for n, off in ((14, 9000), (20, 16000)):
            S.evaluate("([n,off,t])=>__mc.TDUI.startPlayback({n,boss:'normal',seed:7,towers:__mc.ACCT.A.me.td.towers,hpBefore:20,map:t,result:'win'},off)", [n, off, tr]); S.evaluate('__mc.UI.closeModal()')
            S.wait_for_timeout(2200)
            S.screenshot(path=os.path.join(ROOT, 'tools/shots/map-%s-wave%d.png' % (tr, n)))
            S.evaluate("document.getElementById('tdSkip')&&document.getElementById('tdSkip').click()"); S.wait_for_timeout(600)
            S.evaluate("__mc.UI.closeModal()")
            if S.locator('#abStay').count(): S.click('#abStay')
            S.wait_for_timeout(300)
        S.evaluate('__mc.TDUI.show(false)'); S.wait_for_timeout(300)
    print('\n'.join(errs[:10]) or 'no page errors')
    b.close()
