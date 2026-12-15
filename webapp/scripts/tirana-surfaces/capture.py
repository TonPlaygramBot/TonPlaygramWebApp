"""Usage: python capture.py /tmp/city.js <output-directory> [view ...]"""
from pathlib import Path
from urllib.parse import urlparse, unquote
from playwright.sync_api import sync_playwright
import base64
import json
import shutil
import sys

public = (Path(__file__).resolve().parents[2] / 'public').resolve()
out = Path(sys.argv[2])
out.mkdir(exist_ok=True, parents=True)


def serve(route):
    url = urlparse(route.request.url)
    if url.netloc != 'localhost':
        return route.abort()
    if url.path == '/':
        return route.fulfill(content_type='text/html', body=(
            '<!doctype html><style>*{margin:0}main{width:100vw;height:100vh}</style><main></main>'))
    if url.path == '/main.js':
        return route.fulfill(path=sys.argv[1], content_type='text/javascript')
    path = (public / unquote(url.path[1:])).resolve()
    if not path.is_relative_to(public) or not path.is_file():
        return route.fulfill(status=404, body='')
    route.fulfill(path=path)


with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=shutil.which('chromium'),
                                 args=['--enable-unsafe-swiftshader'])
    page = browser.new_page(viewport={'width':390,'height':844}, service_workers='block')
    page.set_default_timeout(660000)
    page.route('**/*',serve)
    errors=[]
    def log(message):
        if message.type=='error' or message.text.startswith('qa '):
            print(message.text[:2100],flush=True)
        if 'Shader Error' in message.text:
            errors.append(message.text[:2100])
    page.on('console',log)
    def failed(error):
        print('Page error', str(error)[:360], flush=True)
        errors.append(str(error)[:360])
    page.on('pageerror',failed)
    page.goto('http://localhost/', wait_until='domcontentloaded')
    page.add_script_tag(url='/main.js')
    if errors:
        raise RuntimeError(errors)
    page.wait_for_function('window.ready||window.failed', polling=300)
    views=page.evaluate('window.ready')
    if not views:
        raise RuntimeError(errors)
    for name in sys.argv[3:] or views:
        if name not in views:
            raise ValueError(name)
        result=page.evaluate('name=>window.capture(name)',name)
        (out/(name+'.jpg')).write_bytes(base64.b64decode(result.pop('image')))
        (out/(name+'.json')).write_text(json.dumps(result))
        print(result, flush=True)
        if result['error']:
            errors.append(result['error'])
    browser.close()
    if errors:
        raise RuntimeError(errors)
