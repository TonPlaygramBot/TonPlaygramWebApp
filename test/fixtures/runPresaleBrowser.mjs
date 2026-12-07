import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {mkdtemp, readFile, rm} from 'node:fs/promises';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {setTimeout as wait} from 'node:timers/promises';

export async function runPresaleBrowser({binary, origin, cookie, resumed, other, inviteProof, orderId}) {
  const profile=await mkdtemp(join(tmpdir(),'presale-browser-'));
  const browser=spawn(binary,['--headless','--no-sandbox','--disable-gpu','--disable-background-networking',
    '--no-first-run','--remote-debugging-address=127.0.0.1','--remote-debugging-port=0',
    '--user-data-dir='+profile,'about:blank'],{stdio:['ignore','ignore','ignore']});
  const ended=once(browser,'exit');
  let websocket, seq=0;
  const poll=async work=>{
    for(let i=0;i<100;i++){
      const item=await work();if(item)return item;
      await wait(50);
    }
    throw Error('browser rehearsal timed out');
  };
  try {
    const port=await poll(async()=> (await readFile(join(profile,'DevToolsActivePort'),'utf8').catch(()=>''))?.split('\n')[0]);
    assert.match(port,/^\d+$/);
    const targets=await (await fetch('http://127.0.0.1:'+port+'/json')).json();
    const page=targets.find(item=>item.type==='page');
    websocket=new WebSocket(page.webSocketDebuggerUrl);
    await once(websocket,'open');
    const pending=new Map();
    websocket.addEventListener('message',({data})=>{
      const message=JSON.parse(data), resolve=pending.get(message.id);
      if(resolve){pending.delete(message.id);resolve(message);}
    });
    const rpc=async(method,params={})=>{
      const id=++seq;
      const response=new Promise(resolve=>pending.set(id,resolve));
      websocket.send(JSON.stringify({id,method,params}));
      const message=await response;
      if(message.error)throw Error(message.error.message);
      return message.result;
    };
    const evalPage=async(expression)=> {
      const result=await rpc('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});
      if(result.exceptionDetails)throw Error('browser fixture script failed');
      return result.result.value;
    };
    const useCookie=async(value)=>{
      const [name,token]=value.split('=');
      assert.equal((await rpc('Network.setCookie',{name,value:token,url:origin,path:'/',sameSite:'Strict',httpOnly:true})).success,true);
    };
    await rpc('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:true});
    const pageUrl=origin+'/_fixture/presale/mobile-preview';
    await useCookie(cookie);
    await rpc('Page.navigate',{url:pageUrl});
    await poll(()=>evalPage('document.querySelector("#status")?.textContent==="Existing order recovered."'));
    assert.equal(await evalPage('document.querySelector("#reference").textContent'),orderId);
    assert.equal(await evalPage('document.cookie'), '');
    assert.equal(await evalPage('innerWidth'),390);
    assert.equal(await evalPage('document.documentElement.scrollWidth<=innerWidth'),true);
    await rpc('Page.navigate',{url:origin+'/_fixture/presale/fake-wallet'});
    await poll(()=>evalPage('document.title==="Fake wallet away page"'));
    await useCookie(resumed);
    await rpc('Page.navigate',{url:pageUrl});
    await poll(()=>evalPage('document.title==="Presale rehearsal" && document.querySelector("#status")?.textContent==="Existing order recovered."'));
    assert.equal(await evalPage('document.querySelector("#reference").textContent'),orderId);
    await rpc('Page.reload');
    await poll(()=>evalPage('document.querySelector("#reference")?.textContent=== '+JSON.stringify(orderId)));
    await useCookie(other);
    await rpc('Page.reload');
    await poll(()=>evalPage('document.querySelector("#status")?.textContent==="No order for this account."'));
    assert.equal(await evalPage('document.querySelector("#reference").textContent'),'');
    await evalPage('window.submitFixtureWalletProof('+JSON.stringify(inviteProof)+')');
    assert.equal(await evalPage('document.querySelector("#status").textContent'),'Wallet could not be verified. No payment is available.');
    assert.equal(await evalPage('document.querySelectorAll("button, a, form").length'),0);
  } finally {
    websocket?.close();
    browser.kill('SIGTERM');
    await ended.catch(()=>{});
    await rm(profile,{recursive:true,force:true});
  }
}
