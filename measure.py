import json,subprocess,time,urllib.request,websocket
BASE='https://gpt54098-png.github.io/hook-demo'
chrome=subprocess.Popen(['google-chrome','--headless=new','--disable-gpu','--no-sandbox','--remote-debugging-port=9225','--user-data-dir=/tmp/crmeas','about:blank'],stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
time.sleep(3)
req=urllib.request.Request('http://127.0.0.1:9225/json/new?about:blank',method='PUT')
t=json.load(urllib.request.urlopen(req)); ws=websocket.create_connection(t['webSocketDebuggerUrl'],timeout=90)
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
    return r.get('result',{}).get('value')
cmd('Page.enable'); cmd('Runtime.enable'); cmd('Network.enable')
cmd('Network.setCacheDisabled',cacheDisabled=True)
cmd('Emulation.setDeviceMetricsOverride',width=390,height=844,deviceScaleFactor=3,mobile=True)
cmd('Emulation.setUserAgentOverride',userAgent='Mozilla/5.0 (Linux; Android 12; SM-A125F) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120 Mobile Safari/537.36')
# Slow 3G-ish: 400 kbps down, 400 up, 300 ms RTT
cmd('Network.emulateNetworkConditions',offline=False,latency=300,downloadThroughput=400*1024/8,uploadThroughput=400*1024/8)
OUT={}
for name,path in [('shop','/'),('product','/p/beige-classic-pant.html')]:
    cmd('Network.clearBrowserCache')
    cmd('Page.navigate',url=BASE+path)
    time.sleep(9)
    data=ev("""(function(){
      var n=performance.getEntriesByType('navigation')[0]||{};
      var res=performance.getEntriesByType('resource');
      var total=res.reduce(function(a,x){return a+(x.transferSize||0)},0)+(n.transferSize||0);
      var lcp=0,fcp=0;
      try{var p=performance.getEntriesByType('paint');p.forEach(function(e){if(e.name==='first-contentful-paint')fcp=e.startTime});}catch(e){}
      var l=performance.getEntriesByType('largest-contentful-paint');if(l.length)lcp=l[l.length-1].startTime;
      return JSON.stringify({bytes:total,reqs:res.length+1,fcp:Math.round(fcp),lcp:Math.round(lcp),
        dcl:Math.round(n.domContentLoadedEventEnd||0),load:Math.round(n.loadEventEnd||0),
        files:res.map(function(x){return x.name.split('/').pop()+' '+(x.transferSize||0)})});
    })()""")
    OUT[name]=json.loads(data)
print(json.dumps(OUT,indent=1))
ws.close(); chrome.terminate()
