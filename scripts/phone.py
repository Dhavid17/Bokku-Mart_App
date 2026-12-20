"""Installs both apps on a real Android system, uses them, and fails on any crash."""
import os, re, subprocess, sys, time
import xml.etree.ElementTree as ET

apks, shots = sys.argv[1], sys.argv[2]
os.makedirs(shots, exist_ok=True)
SHOP, STAFF = 'ng.concept.bokkumart', 'ng.concept.bokkustaff'

def adb(*a, binary=False, check=True):
    r = subprocess.run(['adb', *a], capture_output=True, timeout=180)
    if check and r.returncode: raise SystemExit(f'adb {a}: {r.stderr.decode()[-400:]}')
    return r.stdout if binary else r.stdout.decode(errors='replace')

def nodes():
    for _ in range(6):
        # Remove the last reading first, or a failed one would show an old screen.
        adb('shell', 'rm -f /sdcard/w.xml; uiautomator dump /sdcard/w.xml', check=False)
        x = adb('shell', 'cat', '/sdcard/w.xml', check=False)
        if '<hierarchy' in x: return list(ET.fromstring(x[x.index('<'):]).iter('node'))
        time.sleep(1)
    return []

def find(words, exact=False):
    for n in nodes():
        t = (n.get('text') or '') + '\n' + (n.get('content-desc') or '')
        if any(words == p if exact else words.lower() in p.lower() for p in t.split('\n')):
            a = list(map(int, re.findall(r'\d+', n.get('bounds'))))
            if a[2] > a[0] and a[3] > a[1]: return (a[0] + a[2]) // 2, (a[1] + a[3]) // 2
    return None

def see(words, wait=25, exact=False):
    end = time.time() + wait
    while time.time() < end:
        p = find(words, exact)
        if p: print('  saw', words); return p
        time.sleep(1)
    shot('missing'); print('\n'.join(sorted({(n.get('text') or n.get('content-desc') or '') for n in nodes()})))
    logs(); raise SystemExit(f'Could not see: {words}')

def tap(words, **k):
    x, y = see(words, **k); adb('shell', 'input', 'tap', str(x), str(y)); time.sleep(1.2)

def allow(words, exact=False):
    # Android's own question. Tap until it has really gone, because a slow phone can miss the first one.
    see(words, exact=exact)
    for _ in range(8):
        p = find(words, exact)
        if not p: return
        adb('shell', 'input', 'tap', str(p[0]), str(p[1])); time.sleep(2.5)
    raise SystemExit(f'{words} would not close')

count = 0
def shot(name):
    global count; count += 1
    open(f'{shots}/{count:02d}-{name}.png', 'wb').write(adb('exec-out', 'screencap', '-p', binary=True))

def logs():
    print(adb('logcat', '-d', '-t', '400', 'AndroidRuntime:E', 'ReactNativeJS:V', 'ReactNative:E', '*:S', check=False)[-6000:])

def alive(pkg):
    if not adb('shell', 'pidof', pkg, check=False).strip(): logs(); raise SystemExit(f'{pkg} stopped')
    log = adb('logcat', '-d', 'AndroidRuntime:E', 'ReactNativeJS:E', '*:S', check=False)
    if f'Process: {pkg}' in log: print(log[-6000:]); raise SystemExit(f'{pkg} crashed')

adb('logcat', '-c')
for a in ('shopper', 'staff'): print(a, adb('install', '-r', f'{apks}/bokku-{a}-emulator.apk').strip())

print('Shopper')
adb('shell', 'monkey', '-p', SHOP, '-c', 'android.intent.category.LAUNCHER', '1')
see('What should we call you', wait=90); shot('welcome')
tap('Start with messages on'); time.sleep(1); shot('ask')
allow('Allow', exact=True)
see('nearly finished', wait=30); time.sleep(5); shot('home')
n = adb('shell', 'dumpsys', 'notification', '--noredact')
assert 'Welcome to Bokku Mart' in n, 'no welcome notification'
print('  welcome notification is on the phone')
tap('Refill all'); time.sleep(1); tap('Basket,'); see('items from Ketu'); shot('basket')
adb('shell', 'input', 'keyevent', 'KEYCODE_HOME'); time.sleep(3)
alarms = adb('shell', 'dumpsys', 'alarm').split('\n')
mine = [i for i, l in enumerate(alarms) if 'Alarm{' in l and SHOP in l]
for i in mine[:6]: print('   ', ' '.join(x.strip() for x in alarms[i:i + 4])[:300])
print('  booked alarms:', len(mine)); assert mine, 'the left basket reminder was not booked'
adb('shell', 'monkey', '-p', SHOP, '-c', 'android.intent.category.LAUNCHER', '1'); time.sleep(2)
tap('Pay and get pass'); see('Show this at the door'); time.sleep(1); shot('pass')
code = next((n.get('text') for n in nodes() if re.fullmatch(r'[A-HJ-NP-Z2-9]{6}', n.get('text') or '')), None); print('  pass', code)
adb('shell', 'input', 'keyevent', 'KEYCODE_BACK'); time.sleep(1); tap('Scan', exact=True); shot('scan'); tap('Turn on the camera'); time.sleep(1)
allow('While using the app'); time.sleep(4); shot('camera'); alive(SHOP)

print('Staff')
adb('shell', 'monkey', '-p', STAFF, '-c', 'android.intent.category.LAUNCHER', '1'); time.sleep(6)
if find('Allow', True): allow('Allow', exact=True)
see('orders to pack', wait=90); shot('queue')
tap('Chidi'); tap('Start packing'); see('It is finished'); shot('packing')
adb('shell', 'input', 'keyevent', 'KEYCODE_BACK'); time.sleep(1)
tap('Door', exact=True)
# Codes first, camera last: this machine draws the camera in software and everything else slows to a crawl.
def code(text, answer):
    tap('Pass code'); adb('shell', 'input', 'text', text); see(text); adb('shell', 'input', 'keyevent', 'KEYCODE_ENTER'); see(answer)
code('H4WTXE', 'Not packed yet'); shot('notready'); tap('Next person')
code('ZZZZZZ', 'Not a pass'); shot('stopped'); tap('Next person')
tap('Today', exact=True); see('app orders'); shot('today'); time.sleep(15)
n = adb('shell', 'dumpsys', 'notification', '--noredact'); assert 'New order to pack' in n, 'no new order notification'; print('  new order notification is on the phone')
tap('Door', exact=True); tap('Turn on the camera'); time.sleep(1); allow('While using the app'); time.sleep(4); shot('door')
alive(STAFF)

print('Both apps on one phone')
def view(link): adb('shell', f"am start -a android.intent.action.VIEW -d '{link}'"); time.sleep(3)
tap('Pack', exact=False); view('bokkumart://'); time.sleep(2)
tap('Shop', exact=True); tap('Search, or paste'); tap('Try the example'); tap('Add 4 items'); see('items from')
for _ in range(6):
    # Scroll until it is clear of the pay button, not only present on the page.
    spot = find('Pack it for me')
    if spot and spot[1] < 1400: break
    adb('shell', 'input', 'swipe', '500', '1500', '500', '900', '400'); time.sleep(1.5)
tap('Pack it for me'); tap('Pay and pack it'); see('Your shopping is being packed'); shot('collect')
for _ in range(4):
    if find('Send to the staff app'): break
    adb('shell', 'input', 'swipe', '500', '1500', '500', '900', '250'); time.sleep(1)
tap('Send to the staff app'); see('New order to pack'); shot('handover')
tap('Open the order'); see('New shopper'); tap('Start packing'); see('It is finished'); shot('neworder'); alive(STAFF)

print('Nearest store')
adb('shell', 'settings', 'put', 'secure', 'location_mode', '3', check=False)
for _ in range(3): adb('emu', 'geo', 'fix', '3.983', '6.584', check=False); time.sleep(1)
view('bokkumart://'); tap('Done', exact=True) if find('Done', True) else None
tap('Shop', exact=True); tap('Change store'); tap('Find the nearest one'); time.sleep(2)
if find('While using the app'): allow('While using the app')
for _ in range(4): adb('emu', 'geo', 'fix', '3.983', '6.584', check=False); time.sleep(2)
for _ in range(12):
    if find('about') or find('We could not find you'): break
    adb('emu', 'geo', 'fix', '3.983', '6.584', check=False); time.sleep(2)
# A test phone may have no location at all. Then the app must say so and still let people choose.
if find('about'): print('  nearest store chosen')
else: see('pick your store below'); print('  NO LOCATION on this test phone, the app said so')
shot('nearest'); tap('Close', exact=True)

print('Price alert while the app is closed')
view('bokkumart://product/rice5'); see('Long grain rice')
for _ in range(4):
    if find('8,450'): break
    adb('shell', 'input', 'swipe', '500', '1500', '500', '800', '250'); time.sleep(1)
tap('8,450'); time.sleep(2); adb('shell', 'input', 'keyevent', 'KEYCODE_HOME')
for _ in range(36):
    if 'Long grain rice is now' in adb('shell', 'dumpsys', 'notification', '--noredact'): print('  price alert arrived'); break
    time.sleep(5)
else: logs(); raise SystemExit('the price alert never came')
view('bokkumart://product/rice5'); time.sleep(4); see('8,450'); shot('newprice'); alive(SHOP)
print('Both apps ran with no crash.')
