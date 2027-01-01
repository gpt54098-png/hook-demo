import json,subprocess,time,urllib.request,websocket,base64,sys
BASE='https://gpt54098-png.github.io/hook-demo'
chrome=subprocess.Popen(['google-chrome','--headless=new','--disable-gpu','--no-sandbox','--remote-debugging-port=9223','--user-data-dir=/tmp/crdbg','about:blank'],stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
time.sleep(3)
req=urllib.request.Request('http://127.0.0.1:9223/json/new?about:blank',method='PUT')
t=json.load(urllib.request.urlopen(req)); ws=websocket.create_connection(t['webSocketDebuggerUrl'],timeout=60)
i=[0]
def cmd(m,**p):
    i[0]+=1; ws.send(json.dumps({'id':i[0],'method':m,'params':p}))
    while True:
        r=json.loads(ws.recv())
        if r.get('id')==i[0]:
            if 'error' in r: raise RuntimeError(r['error'])
            return r.get('result',{})
def ev(x):
    r=cmd('Runtime.evaluate',expression=x,returnByValue=True,awaitPromise=True)
    if 'exceptionDetails' in r: return 'EXC: '+json.dumps(r['exceptionDetails'])[:300]
    return r.get('result',{}).get('value')
cmd('Page.enable'); cmd('Runtime.enable')
cmd('Emulation.setDeviceMetricsOverride',width=390,height=844,deviceScaleFactor=2,mobile=True)
cmd('Page.navigate',url=BASE+'/p/beige-classic-pant.html'); time.sleep(3)
print('url',ev('location.href'))
print('size inputs',ev("document.querySelectorAll('.sizes input').length"))
print('click size',ev("document.querySelector('.sizes input').click()"))
print('click add',ev("document.querySelector('button[value=bag]').click()"))
time.sleep(2)
print('after url',ev('location.href'))
print('bag',ev("localStorage.getItem('hook_bag_v1')"))
print('errors',ev("window.__err||'none'"))
ws.close(); chrome.terminate()
