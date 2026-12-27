"""Exercise only the staged build or its exact hosted counterpart."""
from contextlib import contextmanager
from functools import partial
from hashlib import sha256
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
import json
import shutil
import subprocess
import sys
import tempfile
import threading

from playwright.sync_api import sync_playwright, expect
from release import ROOT, WEB, get, stage

SLUG = "gradefold"


@contextmanager
def website(live):
    if live:
        yield f"https://loaff123.github.io/{SLUG}/"
        return
    with tempfile.TemporaryDirectory() as d:
        stage(Path(d)/SLUG)
        handler = partial(SimpleHTTPRequestHandler, directory=d)
        with ThreadingHTTPServer(("127.0.0.1", 0), handler) as server:
            t = threading.Thread(target=server.serve_forever, daemon=True)
            t.start()
            try:
                yield f"http://127.0.0.1:{server.server_port}/{SLUG}/"
            finally:
                server.shutdown()
                t.join()


def exercise(browser, url, dest, width, height):
    ctx = browser.new_context(viewport={"width": width, "height": height}, accept_downloads=True)
    page = ctx.new_page()
    page.set_default_timeout(6000)
    loc = page.locator
    errors, requests = [], []
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.on('console', lambda m: errors.append(m.text) if m.type in ('warning','error') else None)
    ctx.on('request', lambda r: requests.append((r.method,r.url)))
    ctx.on('requestfailed', lambda r: errors.append(r.url))
    page.on('response', lambda r: errors.append(r.url) if r.status >= 400 else None)

    def size():
        assert page.evaluate('document.documentElement.scrollWidth<=innerWidth'), width
        assert not page.evaluate("""()=>[...document.querySelectorAll('button,select,input,textarea')]
          .filter(e=>e.getClientRects().length && !(e.textContent.trim() || e.getAttribute('aria-label') || e.labels?.length))
          .map(e=>e.outerHTML)""")

    def shot(lang):
        size()
        page.mouse.move(1,1)
        page.evaluate("window.scrollTo(0,0)")
        page.screenshot(path=dest/f"{lang}-{width}.png",full_page=True)

    page.goto(url)
    expect(loc('#mm')).to_have_value('-8')
    page.reload()
    expect(loc('#status')).to_contain_text('Over limit')
    expect(loc('#limits')).to_contain_text('230 ✕')
    expect(loc('#rank button')).to_have_count(5)
    expect(loc('#gain')).to_contain_text('41.28')
    expect(loc('#map .orange')).to_be_visible()
    expect(loc('#map .blue')).to_be_visible()
    shot('en')
    loc('#lang').click()
    expect(loc('html')).to_have_attribute('lang','zh-Hans')
    expect(loc('#status')).to_contain_text('超出限额')
    shot('zh')
    loc('#lang').click()
    count=len(requests)
    ctx.set_offline(True)
    loc('#allowed').focus()
    page.keyboard.press('Enter')
    expect(loc('#mm')).to_have_value('-3')
    expect(loc('#status')).to_contain_text('Within limits')
    loc('#slide').focus()
    page.keyboard.press('ArrowRight')
    expect(loc('#mm')).to_have_value('-2')
    loc('#optimal').click()
    before=loc('#map .orange').get_attribute('d')
    loc('#high').click()
    assert before!=loc('#map .orange').get_attribute('d')
    expect(loc('#totals')).to_contain_text('798.34')
    loc('#map').focus()
    page.keyboard.press('ArrowRight')
    expect(loc('#cell')).to_contain_text('R5 C6')
    page.keyboard.press('[')
    expect(loc('#cell')).to_contain_text('R5 C5')
    loc('#D').click()
    expect(loc('#stats')).to_contain_text('82 unknown')
    expect(loc('#cell')).to_contain_text('D → D')
    loc('#unknown').click()
    expect(loc('#stats')).to_contain_text('83 unknown')
    loc('#k').fill('2')
    loc('#k').press('Tab')
    expect(loc('#rank button')).to_have_count(2)
    loc('#rank button').nth(1).click()
    expect(loc('#cell')).to_contain_text('R6 C4')
    loc('#map').click()
    expect(loc('#cell')).not_to_contain_text('R6 C4')
    for control in ['row', 'col']:
        loc('#'+control).fill('1')
    loc('#find').click()
    expect(loc('#missing')).to_contain_text('No active')
    loc('#col').fill('3')
    loc('#find').click()
    expect(loc('#cell')).to_contain_text('R1 C3')
    loc('#site').select_option('saddle')
    expect(loc('#high')).to_contain_text('33.33')
    loc('#mm').fill('17')
    loc('#mm').press('Tab')
    expect(loc('#status')).to_contain_text('Over limit')
    loc('#edit').click()
    size()
    page.keyboard.press('Escape')
    expect(loc('#editor')).to_be_hidden()
    loc('#edit').click()
    job=json.loads(loc('#raw').input_value())
    job.update(imports=0,exports=0)
    loc('#raw').fill(json.dumps(job))
    loc('#apply').click()
    expect(loc('#status')).to_contain_text('No shift')
    expect(loc('#allowed')).to_be_disabled()
    expect(loc('#alternatives')).to_contain_text('Import 67 m³ (+334 mm)')
    loc('#caps summary').click()
    expect(loc('#exports')).to_have_value('0')
    loc('#imports').fill('66')
    loc('#budget button').click()
    expect(loc('#allowed')).to_be_disabled()
    loc('#caps summary').click()
    loc('#imports').fill('67')
    size()
    loc('#budget button').click()
    loc('#allowed').click()
    expect(loc('#mm')).to_have_value('334')
    expect(loc('#status')).to_contain_text('Within limits')
    loc('#edit').click()
    loc('#raw').fill('{}')
    loc('#apply').click()
    expect(loc('#error')).to_contain_text('fields')
    loc('#file').set_input_files(dict(name='huge.json',mimeType='application/json',buffer=b' '*131073))
    expect(loc('#error')).to_contain_text('128 KiB')
    expect(loc('#apply')).to_be_disabled()
    loc('#file').set_input_files(ROOT/'examples'/'swiss.json')
    expect(loc('#raw')).to_have_value(get('examples/swiss.json').decode())
    original=loc('#raw').input_value()
    no_credit=json.loads(original)
    del no_credit['credit']
    loc('#raw').fill(json.dumps(no_credit))
    loc('#apply').click()
    expect(loc('#error')).to_contain_text('©swisstopo')
    loc('#raw').fill(original)
    loc('#apply').click()
    expect(loc('#mm')).to_have_value('239')
    expect(loc('#source')).to_contain_text('©swisstopo')
    size()
    for file in ['job.json','report.json','cells.csv']:
        with page.expect_download() as saved:
            loc('#'+file.split('.')[0]).click()
        d=saved.value
        assert d.suggested_filename==file
        assert Path(d.path()).read_bytes()==(dest/'cli'/file).read_bytes()
    loc('#edit').click()
    job=json.loads(loc('#raw').input_value())
    del job['credit']
    loc('#raw').fill(json.dumps(job))
    loc('#apply').click()
    expect(loc('#error')).to_contain_text('©swisstopo')
    loc('#cancel').click()
    loc('#site').select_option('swiss')
    expect(loc('#stats')).to_contain_text('400 unknown')
    if width==320:
        loc('#site').select_option('saddle')
        loc('#edit').click()
        large=json.loads(loc('#raw').input_value())
        large.update(mask=['?'*80]*80,z=[[(i+j)%2*20-10 for i in range(81)] for j in range(81)])
        loc('#raw').fill(json.dumps(large))
        loc('#apply').click()
        expect(loc('#stats')).to_contain_text('6400 unknown')
        loc('#row').fill('80')
        loc('#col').fill('80')
        loc('#find').click()
        expect(loc('#cell')).to_contain_text('R80 C80')
        size()
    assert len(requests)==count
    ctx.set_offline(False)
    assert all(m=='GET' and u.startswith(url) and u[len(url):] in WEB+[''] for m,u in requests),requests
    assert not errors,errors
    if width==1366:
        # Use the same browser network stack for verification. A separate
        # APIRequestContext can have different DNS and proxy routing.
        assets=ctx.new_page()
        for name in WEB:
            if name=='.nojekyll':
                continue
            resp=assets.goto(url+('' if name=='index.html' else name),wait_until='load')
            assert resp.ok and sha256(resp.body()).digest()==sha256(get(name)).digest(),name
        assets.close()
        assert not errors,errors
    ctx.close()
    print('PASS',width,height,'assets, layout, keyboard, both languages, shift, limits, mesh, local import, downloads',flush=True)


if __name__=='__main__':
    if not __debug__:
        sys.exit('Assertions required')
    dest=Path(sys.argv[1]).resolve()
    dest.mkdir()
    subprocess.run(['node','cli.mjs','export','examples/swiss.json',dest/'cli'],
                   cwd=ROOT,check=True,stdout=subprocess.DEVNULL)
    with website('--live' in sys.argv) as url, sync_playwright() as p:
        browser=p.chromium.launch(executable_path=shutil.which('chromium'))
        print(url,browser.version,flush=True)
        for dims in [(1366,900),(390,844),(320,720),(768,1024)]:
            exercise(browser,url,dest,*dims)
        browser.close()
