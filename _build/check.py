#!/usr/bin/env python3
"""Quality check for westhollywoodschool.com.

Runs after every build (build.py calls it) and on every push (GitHub Action).
Problems stop the build; warnings are printed but do not.

  python3 _build/check.py          full check (needs Playwright + Chromium)
  python3 _build/check.py --quick  text and link checks only, no browser
"""
import glob
import html
import os
import re
import socket
import subprocess
import sys
import time

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
QUICK = '--quick' in sys.argv

problems, warnings = [], []


def fail(page, msg):
    problems.append(f'{page}: {msg}')


def warn(page, msg):
    warnings.append(f'{page}: {msg}')


def pages():
    out = []
    for f in sorted(glob.glob(os.path.join(ROOT, '*.html'))):
        s = open(f, encoding='utf-8').read()
        if 'http-equiv="refresh"' in s:
            continue
        out.append((os.path.basename(f), s))
    return out


def visible_text(s):
    s = re.sub(r'<(script|style|svg|noscript)\b.*?</\1>', ' ', s, flags=re.S | re.I)
    s = re.sub(r'<head\b.*?</head>', ' ', s, flags=re.S | re.I)
    s = re.sub(r'<[^>]+>', ' ', s)
    return re.sub(r'\s+', ' ', html.unescape(s))


# ---------- text standards ----------
BANNED = [
    (r'\boffice\b', 'say "us" instead of "office"'),
    (r'\bGoogle Sheets?\b', 'do not mention Google Sheets'),
]
PRIVACY_NAMES = r'\b(Google|Meta|Facebook|Instagram|Cloudflare|Formspree|GitHub)\b'


def check_text(name, s):
    t = visible_text(s)
    for pat, why in BANNED:
        for m in re.finditer(pat, t, re.I):
            fail(name, f'{why}: "...{t[max(0, m.start()-40):m.end()+30].strip()}..."')
    # em dash inside a sentence (word — word); dashes in ranges or labels are fine
    for m in re.finditer(r'[a-z,]\s*—\s*[a-z]', t):
        fail(name, f'em dash in a sentence: "...{t[max(0, m.start()-40):m.end()+30].strip()}..."')
    if name == 'privacy.html':
        main = re.search(r'<main\b.*?</main>', s, re.S)
        mt = visible_text(main.group(0) if main else s)
        for m in re.finditer(PRIVACY_NAMES, mt):
            fail(name, f'privacy policy names a company ("{m.group(0)}"); describe providers by role')


# ---------- links, images, page basics ----------
def target_exists(href):
    path = href.split('#')[0].split('?')[0]
    if path in ('', '/'):
        return True
    p = os.path.join(ROOT, path.lstrip('/'))
    return os.path.exists(p) or os.path.exists(p + '.html') or os.path.exists(os.path.join(p, 'index.html'))


def check_structure(name, s):
    for href in set(re.findall(r'\s(?:href|src)="(/[^"]*)"', s)):
        if href.startswith('//'):
            continue
        if not target_exists(href):
            fail(name, f'broken link or file: {href}')
    for tag in re.findall(r'<img\b[^>]*>', s):
        if ' alt=' not in tag:
            fail(name, f'image without alt text: {tag[:80]}')
    if 'http-equiv="Content-Security-Policy"' not in s:
        fail(name, 'missing the security policy tag')
    if len(re.findall(r'<h1\b', s)) != 1:
        fail(name, 'should have exactly one main heading (h1)')
    if not re.search(r'<title>[^<]{5,}</title>', s):
        fail(name, 'missing a page title')
    if not re.search(r'<meta name="description" content="[^"]{30,}"', s):
        fail(name, 'missing a page description')


# ---------- rendered checks (real browser) ----------
SPLIT_JS = r"""() => {
  const out = []; const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT); let n;
  while ((n = w.nextNode())) {
    const el = n.parentElement; if (!el) continue; const cs = getComputedStyle(el);
    if (cs.display === 'none' || cs.visibility === 'hidden' || el.closest('[aria-hidden="true"],script,style,.hero-slide:not(.active),.mobnav,.wc-panel,.wc-peek,#pc-note')) continue;
    const re = /\S{3,}/g; let m;
    while ((m = re.exec(n.data))) {
      const r = document.createRange(); r.setStart(n, m.index); r.setEnd(n, m.index + m[0].length);
      const tops = new Set([...r.getClientRects()].filter(x => x.width > 0).map(x => Math.round(x.top)));
      if (tops.size > 1) out.push(m[0]);
    }
  }
  return {split: [...new Set(out)].slice(0, 5), wide: document.documentElement.scrollWidth > innerWidth + 1};
}"""
SCALE_JS = r"""() => {
  return [...document.querySelectorAll('main p')].filter(e => e.offsetParent && !e.closest('.hero,.toy-wrap,.feat-wrap,.calendar-intro') && !e.classList.contains('signature'))
    .map(e => getComputedStyle(e).fontSize).filter(fs => !['13px','14.5px','16px','17px','18px'].includes(fs));
}"""
CONTRAST_JS = r"""() => {
  const px = c => (c.match(/[\d.]+/g) || []).map(Number);
  const lum = ([r,g,b]) => { const f = v => { v /= 255; return v <= .03928 ? v/12.92 : Math.pow((v+.055)/1.055, 2.4) }; return .2126*f(r)+.7152*f(g)+.0722*f(b) };
  const bg = e => { while (e) { const c = getComputedStyle(e); if (c.backgroundImage !== 'none') return null; const p = px(c.backgroundColor); if (p.length < 4 || p[3] > .9) return p; e = e.parentElement } return [255,255,255] };
  const out = [];
  document.querySelectorAll('main p, main li, main a, main h3, main label, footer a, footer p').forEach(e => {
    if (!e.offsetParent || ![...e.childNodes].some(n => n.nodeType === 3 && n.data.trim())) return;
    const c = getComputedStyle(e), b = bg(e); if (!b) return; const f = px(c.color); if (f.length > 3 && f[3] < 1) return;
    const L1 = lum(f), L2 = lum(b), r = (Math.max(L1,L2)+.05)/(Math.min(L1,L2)+.05);
    const big = parseFloat(c.fontSize) >= 24 || (parseFloat(c.fontSize) >= 18.66 && +c.fontWeight >= 700);
    if (r < (big ? 3 : 4.5)) out.push(r.toFixed(2) + ' "' + e.textContent.trim().slice(0, 30) + '"');
  });
  return out.slice(0, 5);
}"""


def free_port():
    s = socket.socket(); s.bind(('127.0.0.1', 0)); p = s.getsockname()[1]; s.close(); return p


def check_rendered(names):
    try:
        from playwright.sync_api import sync_playwright
    except ImportError:
        warn('all pages', 'Playwright not installed, so layout checks were skipped (pip install playwright)')
        return
    port = free_port()
    srv = subprocess.Popen([sys.executable, '-m', 'http.server', str(port), '--bind', '127.0.0.1'],
                           cwd=ROOT, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    time.sleep(1)
    try:
        with sync_playwright() as p:
            b = p.chromium.launch()
            seed = "try{localStorage.setItem('whcp-privacy','in')}catch(e){}"
            for width, mobile in ((360, True), (390, True), (412, True), (1024, False), (1280, False), (1440, False)):
                ctx = b.new_context(viewport={'width': width, 'height': 860}, is_mobile=mobile)
                ctx.add_init_script(seed)
                ctx.route('**/*', lambda r: r.abort() if not r.request.url.startswith(f'http://127.0.0.1:{port}') else r.continue_())
                pg = ctx.new_page()
                errs = []
                pg.on('pageerror', lambda e: errs.append(str(e)[:160]))
                for name in names:
                    errs.clear()
                    pg.goto(f'http://127.0.0.1:{port}/{name}', wait_until='domcontentloaded')
                    pg.wait_for_timeout(150)
                    r = pg.evaluate(SPLIT_JS)
                    if r['wide']:
                        fail(name, f'page is wider than the screen at {width}px')
                    if r['split']:
                        fail(name, f'words split across lines at {width}px: {", ".join(r["split"])}')
                    if width == 1440:
                        off = pg.evaluate(SCALE_JS)
                        if off:
                            fail(name, f'paragraph text off the type scale: {sorted(set(off))}')
                        for c in pg.evaluate(CONTRAST_JS):
                            fail(name, f'low contrast text {c}')
                    for e in errs:
                        fail(name, f'script error at {width}px: {e}')
                ctx.close()
            b.close()
    finally:
        srv.terminate()


APPS = ['frontdesk-q7m4x2/index.html', 'frontdesk-q7m4x2/staff/index.html', 'board/index.html']


def check_apps():
    """The tablet, staff phone and lobby board follow the same brand standard as the website."""
    import base64, hashlib
    for rel in APPS:
        path = os.path.join(ROOT, rel)
        if not os.path.exists(path):
            continue
        s = open(path, encoding='utf-8').read()
        if 'href="/assets/brand.css"' not in s:
            fail(rel, 'does not load the shared brand file (/assets/brand.css)')
        if re.search(r'fonts\.(googleapis|gstatic)\.com', s):
            fail(rel, 'loads fonts from Google instead of the self-hosted brand fonts')
        css = ''.join(re.findall(r'<style[^>]*>(.*?)</style>', s, re.S))
        for fam in set(re.findall(r'font-family:\s*([^;}]+)', css)):
            if not re.match(r"var\(--(display|body|mark|ios|f-mark|f-head|f-ui)\b|inherit", fam.strip()):
                fail(rel, f'font not from the brand standard: {fam.strip()[:60]}')
        for name in re.findall(r"--(?:display|body|mark|ios):([^;]+);", css):
            if not name.strip().startswith('var(--f-'):
                fail(rel, f'font variable not mapped to the brand file: {name.strip()[:60]}')
        # security policy must list a fingerprint for every script block (rerun _build/csp_apps.py after edits)
        meta = re.search(r'Content-Security-Policy" content="([^"]*)"', s)
        listed = set(re.findall(r"'sha256-([^']+)'", meta.group(1))) if meta else set()
        for m in re.finditer(r'<script>(.*?)</script>', s, re.S):
            h = base64.b64encode(hashlib.sha256(m.group(1).encode('utf-8')).digest()).decode()
            if h not in listed:
                fail(rel, 'a script changed but its security fingerprint was not refreshed (run _build/csp_apps.py)')
                break
        if 'office' in visible_text(s).lower() and rel == 'board/index.html':
            fail(rel, 'say "us" instead of "office"')


def main():
    ps = pages()
    for name, s in ps:
        check_text(name, s)
        check_structure(name, s)
    check_apps()
    if not QUICK:
        check_rendered([n for n, _ in ps])
    for w in warnings:
        print('  warning  ' + w)
    if problems:
        print(f'\nQuality check FAILED: {len(problems)} problem(s)')
        for p in problems:
            print('  problem  ' + p)
        sys.exit(1)
    print(f'Quality check passed: {len(ps)} pages, 3 apps' + ('' if QUICK else ', 6 screen widths') +
          (f', {len(warnings)} warning(s)' if warnings else ''))


if __name__ == '__main__':
    main()
