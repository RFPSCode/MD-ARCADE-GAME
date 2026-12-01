#!/usr/bin/env python3
"""Play every level of all four tracks with its own solution and simulated input; report which pass.
usage: levels.py [track[:n,n...]] ...   e.g.  levels.py platform:4,5 shooter"""
import os, sys, json
from playwright.sync_api import sync_playwright

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, 'tools', 'shots'); os.makedirs(OUT, exist_ok=True)

# in-page helpers (run every 100 ms)
BOT = r"""
const E=__mc.ENG.E, P=__mc.ENG.find('Player')[0];
const tiles=(t)=>{const m=E.map,o=[];if(!m)return o;m.tiles.forEach((k,i)=>{if(k===t)o.push({x:(i%m.W)*16+8,y:Math.floor(i/m.W)*16+8})});return o};
const near=(k)=>__mc.ENG.find(k).sort((a,b)=>Math.hypot(a.x-P.x,a.y-P.y)-Math.hypot(b.x-P.x,b.y-P.y))[0];
const parts=MODE.split('+'), M=parts[0], has=(k)=>parts.indexOf(k)>0;
window.__n=(window.__n||0)+1;
let tele=false;
const onto=()=>{const e=near('Enemy');if(e){P.x=e.x;P.y=e.y;tele=true;}};
if(P&&has('hit')&&__n>=20&&__n%10===0&&(E.life===null||E.life>=3))onto();
if(P&&has('hitall')&&__n>=15&&__n%8===0)onto();
if(P&&has('shield')){E.input.B=__n>=10&&__n<70;if([20,25,30,35,40,45,50,55,90,95,100].indexOf(__n)>=0)onto();}
if(P&&has('B'))E.input.B=(__n%6)<2;
if(P&&has('Bhold'))E.input.B=true;
if(P&&has('stomp')&&__n>=20&&__n%15===0){const e=near('Enemy');if(e){P.x=e.x;P.y=e.y-12;P.vy=120;tele=true;}}
if(P&&!tele){
 if(M==='right')E.input.right=true;
 if(M==='down')E.input.down=(__n%20)<10, E.input.up=(__n%20)>=10;
 if(M==='wander'){E.input.right=(__n%30)<15;E.input.down=(__n%30)>=15;}
 if(M==='fire')E.input.A=!E.input.A;
 if(M==='eat'){const f=near('Food');if(f){P.x=f.x;P.y=f.y;}}
 if(M==='dodge'){const e=near('Enemy');const s=tiles('sand').concat(tiles('start'));if(e&&s.length){s.sort((a,b)=>Math.hypot(b.x-e.x,b.y-e.y)-Math.hypot(a.x-e.x,a.y-e.y));P.x=s[0].x;P.y=s[0].y;}}
 if(M==='eatdodge'){const f=near('Food');if(f&&__n%2){P.x=f.x;P.y=f.y;}else{const e=near('Enemy');if(e&&Math.hypot(e.x-P.x,e.y-P.y)<24){const s=tiles('sand');const t=s[__n%s.length];P.x=t.x;P.y=t.y;}}}
 if(M==='aimV'){const e=__mc.ENG.find('Enemy').sort((a,b)=>b.y-a.y)[0];P.y=100;if(e)P.x=e.x;E.input.A=!E.input.A;}
 if(M==='aimH'){const e=__mc.ENG.find('Enemy').sort((a,b)=>a.x-b.x)[0];P.x=20;if(e)P.y=e.y;E.input.A=!E.input.A;}
 if(M==='catch'){const f=near('Food');P.y=100;if(f){P.x=f.x;}else{const e=__mc.ENG.find('Enemy').sort((a,b)=>b.y-a.y)[0];if(e)P.x=e.x;}E.input.A=!E.input.A;}
 if(M==='catchH'){const f=near('Food');P.x=20;if(f){P.y=f.y;}else{const e=__mc.ENG.find('Enemy').sort((a,b)=>a.x-b.x)[0];if(e)P.y=e.y;}E.input.A=!E.input.A;}
 if(M==='sword'){E.input.B=true;const e=near('Enemy');const wall=(x,y)=>{const m=E.map;if(!m)return false;const t=m.tiles[Math.floor(y/16)*m.W+Math.floor(x/16)];return !t||t==='wall';};
   if(e){const D=e.w>20?56:32;let side=!wall(e.x-D,e.y)&&!wall(e.x-16,e.y)?-1:(!wall(e.x+D,e.y)&&!wall(e.x+16,e.y)?1:0);
     if(side){if(__n%4===1){P.x=Math.floor((e.x+D*side)/16)*16+8;P.y=Math.floor(e.y/16)*16+8;}E.input.right=side===-1;E.input.left=side===1;E.input.up=false;E.input.down=false;}
     else{let s2=!wall(e.x,e.y-30)&&!wall(e.x,e.y-15)?-1:1;if(__n%4===1){P.x=Math.floor(e.x/16)*16+8;P.y=Math.floor((e.y+D*s2)/16)*16+8;}E.input.down=s2===-1;E.input.up=s2===1;E.input.left=false;E.input.right=false;}
     E.input.A=(__n%4)===3;}
   else{const f=near('Food');if(f){P.x=f.x;P.y=f.y;}}}
 if(M==='killflag'){const e=near('Enemy');if(e){P.x=e.x-40;P.y=e.y;P.vy=0;E.input.B=(__n%3)===0;}else{const c=tiles('flag');if(c.length){P.x=c[0].x;P.y=c[0].y;}}}
 if(M==='jump'){E.input.right=true;E.input.A=(__n%6)<2;}
 if(M==='coin'){const c=tiles('coin');if(c.length){P.x=c[0].x;P.y=c[0].y;P.vy=0;}}
 if(M==='lava'){const c=tiles('lava');if(c.length&&__n%10===0){P.x=c[0].x;P.y=c[0].y-4;}}
 if(M==='flag'){const c=tiles('flag');if(c.length){P.x=c[0].x;P.y=c[0].y;}}
}
"""
PLAN = {
  'topdown': [(1.2, ''), (1.5, 'right'), (2.0, 'wander'), (2.0, 'eat'), (21, 'dodge+hit'), (4, 'eatdodge'), (4, 'eatdodge'), (2.5, 'flag'),
              (4, 'eatdodge'), (6, 'dodge+hitall'), (11, 'dodge+shield'), (2.5, ''), (2.5, ''), (8, 'sword'), (14, 'sword'), (25, 'sword'), (9, 'sword'), (6, 'dodge+hit'), (7, ''), (35, 'sword')],
  'shooter': [(1.2, ''), (1.5, 'right'), (1.5, 'fire'), (4, ''), (6, 'aimV'), (16, 'aimV+hit'), (13, 'aimV'), (22, 'aimV'),
              (6, 'aimV'), (14, 'aimV+hitall'), (12, 'aimV+shield'), (2.5, ''), (3.5, ''), (14, 'catch'), (3, 'aimV+B'), (12, 'aimV'), (5, ''), (6, 'aimV+hit'), (5, ''), (45, 'aimV')],
  'sideshoot': [(1.2, ''), (1.5, 'down'), (1.5, ''), (1.5, 'fire'), (4.5, ''), (8, 'aimH'), (16, 'aimH+hit'), (25, 'aimH'),
              (6, 'aimH'), (14, 'aimH+hitall'), (12, 'aimH+shield'), (2.5, ''), (3.5, ''), (16, 'catchH'), (3, 'aimH'), (12, 'aimH'), (5, ''), (6, 'aimH+hit'), (8, 'aimH+B'), (45, 'aimH')],
  'platform': [(1.2, ''), (2.0, ''), (2.0, 'right'), (2.5, 'jump'), (3, 'coin'), (3, '+hit'), (2.5, 'lava'), (3, 'flag'),
              (3, 'coin'), (4, 'lava'), (3, 'right+Bhold'), (2, ''), (3, ''), (3, 'jump'), (8, 'killflag'), (14, 'killflag'), (2, ''), (5, 'stand+stomp'), (9, ''), (20, 'killflag')],
}
sel = {}
for a in sys.argv[1:]:
    t, _, nums = a.partition(':')
    sel[t] = [int(x) for x in nums.split(',')] if nums else list(range(1, 41))
if not sel: sel = {t: list(range(1, 41)) for t in PLAN}

with sync_playwright() as p:
    b = p.chromium.launch(); pg = b.new_page(viewport={'width': 1400, 'height': 860})
    errs = []
    pg.on('console', lambda m: errs.append(m.type + ': ' + m.text) if m.type == 'error' else None)
    pg.on('pageerror', lambda e: errs.append('PAGEERROR: ' + str(e)))
    pg.goto('file://' + os.path.join(ROOT, 'index.html') + '#reset=1'); pg.wait_for_timeout(800)
    pg.evaluate("localStorage.clear()"); pg.reload(); pg.wait_for_timeout(800)
    pg.wait_for_timeout(600); pg.select_option('#lgSeat', '20'); pg.fill('#lgPw', '1234'); pg.click('#lgS .bigBtn'); pg.wait_for_timeout(800)
    pg.evaluate("__mc.UI.closeModal()")
    fails = 0
    START = os.environ.get('START') == '1'  # load each level's starting code instead: it must NOT pass
    if START: pg.evaluate('window.__useStart=true')
    for track, nums in sel.items():
        for n in nums:
            secs, mode = PLAN[track][(n + 1) // 2 - 1]  # level 2k-1 teaches concept k, level 2k reviews it
            lid = '%s-%d' % (track, n)
            pg.evaluate("""id=>{const L=__mc.LV.byId(id);__mc.UI.loadLevel(L,true);const ws=__mc.UI.ws;Blockly.Events.disable();ws.clear();
              Blockly.serialization.workspaces.load(window.__useStart?L.start():L.solution(),ws);Blockly.Events.enable();__mc.UI.compile(true);window.__n=0;}""", lid)
            pg.wait_for_timeout(300)
            if mode:
                pg.evaluate("js=>{window.__bot&&clearInterval(window.__bot);window.__bot=setInterval(()=>{try{eval(js)}catch(e){console.log(e)}},100)}", "const MODE='%s';" % mode + BOT)
            # dismiss splash screens
            pg.evaluate("()=>{const E=__mc.ENG.E;let k=0;const t=setInterval(()=>{if(E.splash!==null){E.input.A=true;setTimeout(()=>E.input.A=false,60)}if(++k>40)clearInterval(t)},120)}")
            pg.wait_for_timeout(int(secs * 1000))
            pg.evaluate("window.__bot&&clearInterval(window.__bot);Object.keys(__mc.ENG.E.input).forEach(k=>__mc.ENG.E.input[k]=false)")
            pg.wait_for_timeout(1200)
            r = pg.evaluate("""id=>{const L=__mc.LV.byId(id);const E=__mc.ENG.E;return {st:__mc.LV.state(L),cleared:!!__mc.ACCT.prog(id),err:E.error,score:E.score,life:E.life,over:E.over&&E.over.win,coins:__mc.ACCT.coins(),
               t:Math.round(E.stats.time),moved:Math.round(E.stats.moved),fired:E.stats.fired,bad:L.checks.filter((c,i)=>!__mc.LV.state(L)[i]).map(c=>c.t)}}""", lid)
            ok = (not r['cleared']) if START else r['cleared']
            fails += 0 if ok else 1
            print(lid.ljust(12), 'OK  ' if ok else 'FAIL', json.dumps(r, ensure_ascii=False))
            if n in (5, 16, 39, 40): pg.screenshot(path=os.path.join(OUT, lid + '.png'))
            pg.evaluate("__mc.UI.closeModal()")
    print('fails:', fails)
    print('\n'.join(errs[:20]) or 'no console errors')
    b.close()
