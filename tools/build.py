#!/usr/bin/env python3
"""Build: join src/*.js into one index.html and inline Blockly from vendor/ (same idea as Cinderwatch)."""
import glob
import os
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
VENDOR = ['blockly_compressed.js', 'blocks_compressed.js', 'javascript_compressed.js', 'msg-zh-hant.js', 'three.min.js']


def vendor():
    out = []
    for name in VENDOR:
        src = open(os.path.join(ROOT, 'vendor', name), encoding='utf-8').read()
        assert '</script' not in src, name
        out.append('<script>' + src + '</script>')
    return '\n'.join(out)


def app():
    parts = []
    for path in sorted(glob.glob(os.path.join(ROOT, 'src', '*.js'))):
        parts.append('// ---- %s ----\n' % os.path.basename(path) + open(path, encoding='utf-8').read())
    code = "(function(){\n'use strict';\n" + '\n'.join(parts) + '\n})();'
    assert '</script' not in code
    return code


def shared(path):
    src = open(os.path.join(ROOT, 'src', path), encoding='utf-8').read()
    a = src.index('/* @shared-begin'); a = src.index('*/', a) + 2
    return src[a:src.index('/* @shared-end */')]


def backend():
    """backend/Code.gs = the same rule code the browser runs + the Apps Script storage wrapper."""
    head = ('/**\n * Arcade 積木學院 — 班級伺服器（Google Apps Script + 試算表）\n'
            ' * 這個檔案由 tools/build.py 產生：上半部的規則直接取自前端（src/55-td-data.js、src/56-td-sim.js、src/58-td-net.js），\n'
            ' * 所以伺服器和瀏覽器的規則永遠一致。要改規則請改前端原始碼再重新建置。\n */\n')
    util = 'const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);\n'
    tdd = ('const TDD = (() => {\n' + shared('55-td-data.js') +
           '  const TOWER_ORDER = [\'archer\', \'cannon\', \'frost\', \'poison\', \'banner\', \'laser\', \'magic\', \'mine\', \'mortar\'];\n'
           '  return { MAPS, map, SELL_RATE, sellValue, COLS, ROWS, TPS, LEN, PATH, posAt, buildable, TSTAT, ESTAT, BOSS, WAVES, BASE_HP, MAX_TOWERS, PLAN, waveSched, statsOf, rng, TOWER_ORDER };\n})();\n')
    tds = 'const TDS = (() => {\n' + shared('56-td-sim.js') + '  return { create, step, pool, runWave, economy };\n})();\n'
    rules = shared('58-td-net.js')
    wrapper = open(os.path.join(ROOT, 'backend', 'server.js'), encoding='utf-8').read()
    out = head + util + tdd + tds + '\n// ---- shared rules (from src/58-td-net.js) ----\n' + rules + '\n' + wrapper
    with open(os.path.join(ROOT, 'backend', 'Code.gs'), 'w', encoding='utf-8') as f:
        f.write(out)
    # firebase/functions/core.js = the same rules for the Firebase version (Cloud Functions + Firestore)
    fhead = ('/**\n * Arcade 積木學院 — 遊戲規則（Firebase 版伺服器用）\n'
             ' * 這個檔案由 tools/build.py 產生，和前端、Apps Script 版的規則完全相同。請勿直接修改。\n */\n\'use strict\';\n')
    core = fhead + util + tdd + tds + '\n// ---- shared rules (from src/58-td-net.js) ----\n' + rules + '\nmodule.exports = { rules, TDD, TDS, LEVELS };\n'
    os.makedirs(os.path.join(ROOT, 'firebase', 'functions'), exist_ok=True)
    with open(os.path.join(ROOT, 'firebase', 'functions', 'core.js'), 'w', encoding='utf-8') as f:
        f.write(core)


def main():
    backend()
    shell = open(os.path.join(ROOT, 'src', 'shell.html'), encoding='utf-8').read()
    css = open(os.path.join(ROOT, 'src', 'style.css'), encoding='utf-8').read()
    html = shell.replace('/*__CSS__*/', css).replace('<!--__VENDOR__-->', vendor()).replace('/*__APP__*/', app())
    outs = [os.path.join(ROOT, 'index.html')] + sys.argv[1:]
    for out in outs:
        with open(out, 'w', encoding='utf-8') as f:
            f.write(html)
    # teacher.html: the same app, but its sign-in page is the teacher sign-in (students use index.html)
    teacher = html.replace('<title>Arcade 積木學院</title>', '<title>Arcade 積木學院・教師後台</title><script>window.PAGE_ROLE = "teacher";</script>', 1)
    tout = os.path.join(ROOT, 'teacher.html')
    with open(tout, 'w', encoding='utf-8') as f:
        f.write(teacher)
    # firebase/public: the same pages, talking to the Cloud Function at /api on the same site
    import re
    pub = os.path.join(ROOT, 'firebase', 'public'); os.makedirs(pub, exist_ok=True)
    pat = re.compile(r"const BACKEND_URL = '[^']*';")
    for name, page in (('index.html', html), ('teacher.html', teacher)):
        assert len(pat.findall(page)) == 1, name
        with open(os.path.join(pub, name), 'w', encoding='utf-8') as f:
            f.write(pat.sub("const BACKEND_URL = '/api';", page))
    print('built %d bytes -> %s (+ teacher.html)' % (len(html), ', '.join(outs)))


if __name__ == '__main__':
    main()
