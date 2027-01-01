import json, subprocess, time, sys, os, urllib.request, websocket, base64

BASE = sys.argv[1].rstrip('/')
SHOTS = sys.argv[2] if len(sys.argv) > 2 else '/tmp/shots'
os.makedirs(SHOTS, exist_ok=True)

chrome = subprocess.Popen(['google-chrome', '--headless=new', '--disable-gpu', '--no-sandbox',
                           '--remote-debugging-port=9222', '--user-data-dir=/tmp/cr-' + str(os.getpid()),
                           '--hide-scrollbars', 'about:blank'],
                          stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
time.sleep(3)
req=urllib.request.Request('http://127.0.0.1:9222/json/new?about:blank',method='PUT')
tabs = json.load(urllib.request.urlopen(req))
ws = websocket.create_connection(tabs['webSocketDebuggerUrl'], timeout=60)
mid = [0]

def cmd(method, **params):
    mid[0] += 1
    ws.send(json.dumps({'id': mid[0], 'method': method, 'params': params}))
    while True:
        msg = json.loads(ws.recv())
        if msg.get('id') == mid[0]:
            if 'error' in msg:
                raise RuntimeError(msg['error'])
            return msg.get('result', {})

def ev(expr, wait=0):
    r = cmd('Runtime.evaluate', expression=expr, returnByValue=True, awaitPromise=True)
    if wait:
        time.sleep(wait)
    return r.get('result', {}).get('value')

def goto(url, wait=2.5):
    cmd('Page.navigate', url=url)
    time.sleep(wait)
    return ev('document.readyState')

def shot(name, full=False):
    p = os.path.join(SHOTS, name + '.png')
    if full:
        m = cmd('Page.getLayoutMetrics')
        h = min(6000, int(m['cssContentSize']['height']))
        cmd('Emulation.setDeviceMetricsOverride', width=390, height=h, deviceScaleFactor=2, mobile=True)
        time.sleep(0.4)
    r = cmd('Page.captureScreenshot', format='png')
    open(p, 'wb').write(base64.b64decode(r['data']))
    if full:
        cmd('Emulation.setDeviceMetricsOverride', width=390, height=844, deviceScaleFactor=3, mobile=True)
    return p

cmd('Page.enable')
cmd('Runtime.enable')
cmd('Emulation.setDeviceMetricsOverride', width=390, height=844, deviceScaleFactor=3, mobile=True)
cmd('Emulation.setUserAgentOverride', userAgent='Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1')

out = {}

# ---- shop
goto(BASE + '/')
out['shop_title'] = ev('document.title')
out['cards_total'] = ev("document.querySelectorAll('.card').length")
out['cards_visible'] = ev("[...document.querySelectorAll('.card')].filter(c=>c.style.display!=='none').length")
out['pairs_line'] = ev("document.getElementById('npairs').textContent + ' pairs from ' + document.getElementById('nlabels').textContent + ' labels'")
out['lede'] = ev("document.querySelector('.lede').textContent.trim().slice(0,160)")
out['sim_banner'] = ev("document.querySelector('.sim').textContent.slice(0,60)")
out['chips'] = ev("[...document.querySelectorAll('#brandchips .chip')].map(c=>c.textContent).join(' | ')")
out['shapes'] = ev("document.querySelectorAll('#shapechips .chip').length")
shot('01-shop')
shot('01b-shop-full', full=True)

# ---- filter
ev("[...document.querySelectorAll('#brandchips .chip')].find(c=>c.dataset.brand==='Torinese').click()")
time.sleep(0.5)
out['filter_torinese'] = ev("document.getElementById('npairs').textContent + ' pairs / ' + document.getElementById('nlabels').textContent + ' labels / visible ' + [...document.querySelectorAll('.card')].filter(c=>c.style.display!=='none').length")
out['url_after_filter'] = ev('location.search')
shot('02-filter')

ev("[...document.querySelectorAll('#brandchips .chip')].find(c=>!c.dataset.brand).click()")
time.sleep(0.4)

# ---- fit
ev("var i=document.getElementById('waist'); i.value='90'; i.dispatchEvent(new Event('input'))")
time.sleep(0.6)
out['fit_rows'] = ev("document.querySelectorAll('.fit-row').length")
out['fit_head'] = ev("document.querySelector('#fitresults p').textContent")
out['fit_first'] = ev("(document.querySelector('.fit-row')||{}).textContent")
out['fit_labels'] = ev("[...document.querySelectorAll('.fit-labels p')].map(p=>p.textContent).join(' || ')")
ev("document.getElementById('fit').scrollIntoView()")
time.sleep(0.5)
shot('03-fit')

# ---- product page
href = ev("document.querySelector('.card').getAttribute('href')")
out['first_card_href'] = href
goto(BASE + '/' + href)
out['pdp_title'] = ev("document.querySelector('h1').textContent")
out['pdp_brand'] = ev("document.querySelector('.eyebrow').textContent")
out['pdp_label_title'] = ev("document.querySelectorAll('p.small.muted')[0].textContent")
out['pdp_price'] = ev("document.querySelector('.price-lg').textContent")
out['pdp_sizes'] = ev("[...document.querySelectorAll('.sizes input')].map(i=>i.value).join(',')")
out['pdp_chart'] = ev("document.querySelectorAll('.chart-table tbody tr').length")
out['pdp_buyfacts'] = ev("[...document.querySelectorAll('.buyfacts b')].map(b=>b.textContent).join(' || ')")
out['pdp_note'] = ev("document.querySelector('.note').textContent.slice(0,120)")
shot('04-product')
shot('04b-product-full', full=True)

# a product with a chart
chart_slug = ev("""(function(){return null})()""")
goto(BASE + '/p/beige-classic-pant.html')
out['chart_pdp_price'] = ev("document.querySelector('.price-lg').textContent")
out['chart_rows'] = ev("[...document.querySelectorAll('.chart-table tbody tr')].map(r=>r.textContent).join(' | ')")
out['chart_head'] = ev("document.querySelector('.chart-table thead').textContent")
out['chart_note'] = ev("document.querySelector('.chart .small.muted').textContent.slice(0,120)")
ev("document.querySelector('.chart').scrollIntoView()")
time.sleep(0.4)
shot('05-chart')

# ---- add to bag
ev("document.querySelector('.sizes input').click()")
ev("document.querySelector('button[value=bag]').click()")
time.sleep(1.5)
out['bag_url'] = ev('location.pathname')
out['bag_head'] = ev("document.getElementById('bagh').textContent")
out['bag_total'] = ev("(document.querySelector('.totals .grand')||{}).textContent")
out['bag_nav'] = ev("document.querySelector('[data-bag]').textContent")
shot('06-bag')

# ---- checkout
goto(BASE + '/checkout/')
out['co_head'] = ev("document.getElementById('coh').textContent")
out['co_total'] = ev("(document.querySelector('.totals .grand')||{}).textContent")
out['co_btn'] = ev("document.getElementById('cobtn').textContent")
out['co_govs'] = ev("document.querySelectorAll('select[name=governorate] option').length")
ev("""(function(){
  var f=document.getElementById('coform');
  f.querySelector('[name=name]').value='Nexora Ai';
  f.querySelector('[name=phone]').value='01000000000';
  f.querySelector('[name=address]').value='12 Nile St, Giza';
  var s=f.querySelector('[name=governorate]'); s.value='Giza';
  f.querySelector('#cobtn').click();
})()""")
time.sleep(2)
out['order_url'] = ev('location.pathname + location.search')
out['order_head'] = ev("document.getElementById('oh').textContent")
out['order_warn'] = ev("(document.querySelector('.simorder')||{}).textContent")
out['order_total'] = ev("(document.querySelector('.totals .grand')||{}).textContent")
shot('07-order')
shot('07b-order-full', full=True)

# ---- contact / returns
goto(BASE + '/returns/')
out['returns_rows'] = ev("document.querySelectorAll('table.admin tbody tr').length")
out['returns_head'] = ev("document.querySelector('h1').textContent")
shot('08-returns')

# ---- console errors + weights
out['nav_entries'] = ev("performance.getEntriesByType('navigation').length")

print(json.dumps(out, indent=1, ensure_ascii=False))
ws.close()
chrome.terminate()
