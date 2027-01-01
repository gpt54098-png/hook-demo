import json,subprocess,time,urllib.request,websocket,base64,os
BASE='https://gpt54098-png.github.io/hook-demo'
chrome=subprocess.Popen(['google-chrome','--headless=new','--disable-gpu','--no-sandbox','--remote-debugging-port=9224','--user-data-dir=/tmp/crflow','about:blank'],stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
time.sleep(3)
req=urllib.request.Request('http://127.0.0.1:9224/json/new?about:blank',method='PUT')
t=json.load(urllib.request.urlopen(req)); ws=websocket.create_connection(t['webSocketDebuggerUrl'],timeout=60)
i=[0]; events=[]
def cmd(m,**p):
    i[0]+=1; ws.send(json.dumps({'id':i[0],'method':m,'params':p}))
    while True:
        r=json.loads(ws.recv())
        if r.get('id')==i[0]:
            if 'error' in r: raise RuntimeError(r['error'])
            return r.get('result',{})
        if 'method' in r: events.append(r)
def ev(x):
    r=cmd('Runtime.evaluate',expression=x,returnByValue=True,awaitPromise=True)
    if 'exceptionDetails' in r: return 'EXC '+json.dumps(r['exceptionDetails'])[:200]
    return r.get('result',{}).get('value')
def nav(u,w=2.5):
    cmd('Page.navigate',url=u); time.sleep(w)
def shot(n):
    r=cmd('Page.captureScreenshot',format='png'); open('/tmp/shots3/'+n+'.png','wb').write(base64.b64decode(r['data']))
os.makedirs('/tmp/shots3',exist_ok=True)
cmd('Page.enable'); cmd('Runtime.enable'); cmd('Network.enable')
cmd('Emulation.setDeviceMetricsOverride',width=390,height=844,deviceScaleFactor=3,mobile=True)
cmd('Emulation.setUserAgentOverride',userAgent='Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1')
R={}
nav(BASE+'/'); shot('1-shop')
R['shop']=ev("document.querySelectorAll('.card').length+' cards, '+document.getElementById('npairs').textContent+' pairs, '+document.getElementById('nlabels').textContent+' labels'")
ev("var i=document.getElementById('waist');i.value='90';i.dispatchEvent(new Event('input'))"); time.sleep(0.5)
R['fit']=ev("document.querySelectorAll('.fit-row').length+' rows | '+document.querySelector('#fitresults p').textContent")
ev("document.getElementById('fit').scrollIntoView()"); time.sleep(0.5); shot('2-fit')
nav(BASE+'/p/beige-classic-pant.html'); shot('3-product')
R['pdp']=ev("document.querySelector('h1').textContent+' | '+document.querySelector('.price-lg').textContent+' | chart rows '+document.querySelectorAll('.chart-table tbody tr').length")
R['pdp_url']=ev('location.href')
ev("document.querySelector('.sizes input').click()")
ev("document.querySelector('button[value=bag]').click()"); time.sleep(2)
R['bag_url']=ev('location.href')
R['bag_head']=ev("document.getElementById('bagh').textContent")
R['bag_total']=ev("document.querySelector('.totals .grand').textContent")
shot('4-bag')
nav(BASE+'/checkout/'); shot('5-checkout')
R['co_total']=ev("document.querySelector('.totals .grand').textContent")
R['co_btn']=ev("document.getElementById('cobtn').textContent")
ev("""(function(){var f=document.getElementById('coform');
 f.querySelector('[name=name]').value='Nexora Ai';
 f.querySelector('[name=phone]').value='01000000000';
 f.querySelector('[name=address]').value='12 Nile St, Giza';
 f.querySelector('[name=governorate]').value='Giza';
 document.getElementById('cobtn').click();})()""")
time.sleep(2.5)
R['order_url']=ev('location.href')
R['order_head']=ev("document.getElementById('oh').textContent")
R['order_total']=ev("document.querySelector('.totals .grand').textContent")
R['order_warn']=ev("document.querySelector('.simorder strong').textContent")
shot('6-order')
# weights
R['nav_bytes']=ev("(function(){var n=performance.getEntriesByType('navigation')[0];return n.transferSize})()")
R['resources']=ev("(function(){var r=performance.getEntriesByType('resource').map(x=>[x.name.split('/').pop(),x.transferSize,x.encodedBodySize]);return JSON.stringify(r)})()")
print(json.dumps(R,indent=1,ensure_ascii=False))
ws.close(); chrome.terminate()
