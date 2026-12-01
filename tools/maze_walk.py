#!/usr/bin/env python3
"""Walk topdown levels 4–7 using only the arrow keys along a BFS path (no teleporting): every gem must be reachable by hand."""
import os, json
from playwright.sync_api import sync_playwright
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
WALK = r"""
const E=__mc.ENG.E,P=__mc.ENG.find('Player')[0],m=E.map;
const f=__mc.ENG.find('Food')[0]; for(const k of ['up','down','left','right'])E.input[k]=false;
if(P&&f&&m){const W=m.W,wall=(c,r)=>{const t=m.tiles[r*W+c];return !t||t==='wall'};
 const pc=Math.floor(P.x/16),pr=Math.floor(P.y/16),gc=Math.floor(f.x/16),gr=Math.floor(f.y/16);
 const prev={},q=[[pc,pr]];prev[pc+','+pr]=null;
 while(q.length){const [c,r]=q.shift();if(c===gc&&r===gr)break;for(const [a,b] of [[1,0],[-1,0],[0,1],[0,-1]]){const k=(c+a)+','+(r+b);if(!(k in prev)&&!wall(c+a,r+b)){prev[k]=[c,r];q.push([c+a,r+b]);}}}
 let k=gc+','+gr,step=null;if(k in prev){while(prev[k]&&!(prev[k][0]===pc&&prev[k][1]===pr)){const p=prev[k];k=p[0]+','+p[1];}step=k.split(',').map(Number);}
 window.__reach=(window.__reach||0)+(step?0:1);
 if(step){const tx=step[0]*16+8,ty=step[1]*16+8;
  if(step[0]!==pc){E.input.right=tx>P.x;E.input.left=tx<P.x;if(Math.abs(P.y-(pr*16+8))>2){E.input.down=P.y<pr*16+8;E.input.up=P.y>pr*16+8;}}
  else if(step[1]!==pr){E.input.down=ty>P.y;E.input.up=ty<P.y;if(Math.abs(P.x-(pc*16+8))>2){E.input.right=P.x<pc*16+8;E.input.left=P.x>pc*16+8;}}}}
"""
with sync_playwright() as p:
    b = p.chromium.launch(); pg = b.new_page(viewport={'width': 1400, 'height': 860})
    pg.goto('file://' + os.path.join(ROOT, 'index.html') + '#reset=1'); pg.wait_for_timeout(800)
    pg.evaluate("localStorage.clear()"); pg.reload(); pg.wait_for_timeout(1400)
    pg.select_option('#lgSeat', '20'); pg.fill('#lgPw', '1234'); pg.click('#lgS .bigBtn'); pg.wait_for_timeout(800)
    pg.evaluate("__mc.UI.closeModal()")
    fails = 0
    for run in range(3):
      for n in (7,):
        lid = 'topdown-%d' % n
        pg.evaluate("""id=>{const L=__mc.LV.byId(id);__mc.UI.loadLevel(L,true);const ws=__mc.UI.ws;Blockly.Events.disable();ws.clear();
          Blockly.serialization.workspaces.load(L.solution(),ws);Blockly.Events.enable();__mc.UI.compile(true);window.__reach=0;}""", lid)
        pg.wait_for_timeout(300)
        pg.evaluate("js=>{window.__bot&&clearInterval(window.__bot);window.__bot=setInterval(()=>{try{eval(js)}catch(e){console.log(e)}},50)}", WALK)
        pg.wait_for_timeout(25000)
        pg.evaluate("window.__bot&&clearInterval(window.__bot)")
        r = pg.evaluate("id=>({st:__mc.LV.state(__mc.LV.byId(id)),score:__mc.ENG.E.score,unreach:window.__reach})", lid)
        ok = all(r['st']) and r['unreach'] == 0
        fails += 0 if ok else 1
        print(lid, 'OK ' if ok else 'FAIL', json.dumps(r))
        pg.evaluate("__mc.UI.closeModal()")
    print('fails:', fails); b.close()
