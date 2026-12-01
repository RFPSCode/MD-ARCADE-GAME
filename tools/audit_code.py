#!/usr/bin/env python3
"""Every 🧩 程式任務 must tick from the solution alone (no input). Lists those that need playing."""
import os, json
from playwright.sync_api import sync_playwright
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
with sync_playwright() as p:
    b = p.chromium.launch(); pg = b.new_page(viewport={'width': 1400, 'height': 860})
    pg.goto('file://' + os.path.join(ROOT, 'index.html') + '#reset=1'); pg.wait_for_timeout(800)
    pg.evaluate("localStorage.clear()"); pg.reload(); pg.wait_for_timeout(1400)
    pg.select_option('#lgSeat', '20'); pg.fill('#lgPw', '1234'); pg.click('#lgS .bigBtn'); pg.wait_for_timeout(800)
    pg.evaluate("__mc.UI.closeModal()")
    bad = 0
    for tr in ['topdown', 'shooter', 'sideshoot', 'platform']:
        for n in range(1, 21):
            lid = '%s-%d' % (tr, n)
            pg.evaluate("""id=>{const L=__mc.LV.byId(id);__mc.UI.loadLevel(L,true);const ws=__mc.UI.ws;Blockly.Events.disable();ws.clear();
              Blockly.serialization.workspaces.load(L.solution(),ws);Blockly.Events.enable();__mc.UI.compile(true);
              const E=__mc.ENG.E;let k=0;const t=setInterval(()=>{if(E.splash!==null){E.input.A=true;setTimeout(()=>E.input.A=false,60)}if(++k>20)clearInterval(t)},120)}""", lid)
            pg.wait_for_timeout(int(os.environ.get("WAIT","2500")))
            r = pg.evaluate("id=>{const L=__mc.LV.byId(id);const s=__mc.LV.state(L);return L.checks.map((c,i)=>[c.k,s[i],c.t,!!c.s,!!c.r]).filter(x=>x[0]==='code'&&!x[1])}", lid)
            for x in r:
                bad += 1; print(lid.ljust(13), json.dumps(x[2:], ensure_ascii=False))
            pg.evaluate("__mc.UI.closeModal()")
    print('code tasks not ticked by the program alone:', bad); b.close()
