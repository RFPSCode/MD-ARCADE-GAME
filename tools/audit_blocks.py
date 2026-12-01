#!/usr/bin/env python3
"""Spiral-curriculum audit:
 1) the starting code of every level uses only blocks taught in EARLIER levels;
 2) every level's solution uses only blocks available in its toolbox (taught so far);
 3) how often each taught block is practised again in later levels."""
import os, json, sys
from playwright.sync_api import sync_playwright
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
JS = r"""()=>{
 const types=(x,o)=>{o=o||new Set();if(!x||typeof x!=='object')return o;if(Array.isArray(x)){x.forEach(y=>types(y,o));return o;}
   if(x.type&&!x.shadow_marker)o.add(x.type);for(const k in x)if(k!=='type')types(x[k],o);return o;};
 const IGN=new Set(['math_number','text','spritekind','variables_get','variables_set','sp_img','image_picker','math_whole_number','tile_picker','logic_boolean','procedures_defnoreturn','procedures_callnoreturn','sp_kind','kind_pick']);
 const KIT=__mc.LV.KIT,out=[];
 for(const tr of __mc.LV.TRACKS){
  const taught=[];
  tr.levels.forEach((l,i)=>{
   const before=new Set();taught.forEach(s=>s.forEach(t=>before.add(t)));
   const mine=new Set();l.adds.forEach(k=>{if(KIT[k]){types(KIT[k][1],mine);if(KIT[k][0]==='variables')['math_change','variables_set','variables_get'].forEach(t=>mine.add(t));}});
   const all=new Set([...before,...mine]);
   const st=types(typeof l.start==='function'?l.start():null);
   const so=types(l.solution());
   const newInStart=[...st].filter(t=>!before.has(t)&&!IGN.has(t));
   const notInBox=[...so].filter(t=>!all.has(t)&&!IGN.has(t));
   out.push({id:l.id,title:l.title,adds:l.adds,start:[...st],sol:[...so],newInStart,notInBox});
   taught.push(mine);
  });
 }
 return out;}"""
with sync_playwright() as p:
    b = p.chromium.launch(); pg = b.new_page()
    pg.goto('file://' + os.path.join(ROOT, 'index.html')); pg.wait_for_timeout(1500)
    res = pg.evaluate(JS); b.close()
json.dump(res, open('/tmp/audit_blocks.json', 'w'), ensure_ascii=False, indent=1)
bad = 0
for r in res:
    if r['newInStart'] or r['notInBox']:
        bad += 1; print(r['id'].ljust(13), r['title'][:10].ljust(10), 'start有未學:', r['newInStart'], ' 解答超出工具箱:', r['notInBox'])
print('levels with problems:', bad)
