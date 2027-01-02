import json,sys
from pathlib import Path
from playwright.sync_api import sync_playwright
P=Path(sys.argv[1]).resolve()
def run():
 report={}
 with sync_playwright() as p:
  browser=p.chromium.launch(executable_path=__import__('os').environ.get('CHROMIUM_EXECUTABLE','/tmp/chromium'),headless=True,args=['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-dev-shm-usage'])
  for v in ['baseline','candidate']:
   for career in [False,True]:
    page=browser.new_page(viewport={'width':1000,'height':700},device_scale_factor=1)
    errs=[];network=[]
    page.on('pageerror',lambda e:errs.append(str(e)))
    page.on('console',lambda m:errs.append(m.text) if m.type=='error' else None)
    page.on('response',lambda r:network.append([r.status,r.url]) if r.status>=400 else None)
    try:
     page.goto(f'http://127.0.0.1:8377/{v}.html'+('?career=1' if career else ''),wait_until='load',timeout=60000)
     page.wait_for_function('window.kaimiQA !== undefined',timeout=60000)
     ready=page.evaluate('kaimiQA.ready');assert ready[:2]==[True,True],ready
     if career:assert ready[2] is True,ready
     assert ready[3] is True,ready
     runs=[]
     for view,night in [('long',False),('end',False),('close',False),('back',False),('close',True)]:
      info=page.evaluate('([v,n])=>window.kaimiQA.render(v,n)',[view,night]);assert info['glError']==0,info
      name=f'{v}-{"career" if career else "normal"}-{view}-{"night" if night else "day"}.png'
      page.screenshot(path=str(P/name),timeout=30000);info['image']=name;runs.append(info)
     key=v+('-career' if career else '-normal');report[key]={'runs':runs,'errors':errs,'network':network};print(key,ready,'errors',errs,'network',network,'calls',[r['calls'] for r in runs],flush=True)
     assert not errs,errs;assert not network,network
    finally:page.close()
  browser.close()
 (P/'webgl-qa.json').write_text(json.dumps(report,indent=2))
if __name__=='__main__':run()
