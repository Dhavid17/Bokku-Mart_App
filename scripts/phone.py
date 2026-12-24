"""Installs both apps on a real Android system, opens the demo in each, uses them, and fails on any crash."""
import re, time

from phone_kit import *

adb('logcat', '-c')
for a in ('shopper', 'staff'): print(a, adb('install', '-r', f'{apks}/bokku-{a}-emulator.apk').strip())

print('Shopper')
adb('shell', 'monkey', '-p', SHOP, '-c', 'android.intent.category.LAUNCHER', '1')
# The app opens on the real service. The welcome screen offers the demo, which restarts the app.
see('We tell you before the milk finishes', wait=90); shot('welcome-live')
tap('Just looking? Try the demo'); time.sleep(6)
see('This is the demo', wait=90); shot('welcome')
tap('Next', exact=True); see('Skip the queue'); tap('Skip', exact=True); see('Choose your store'); shot('store')
tap('Continue', exact=True); see('What should we call you'); tap('Turn on messages'); time.sleep(1); shot('ask')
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
see('Try the demo with sample data', wait=90); shot('staff-signin'); tap('Try the demo with sample data'); time.sleep(6)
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
print('Wallet, rewards and the game')
view('bokkumart://wallet'); see('In your wallet')
# The note after a top up shows for a moment only, so read the balance, the highest amount on the screen.
def balance():
    found = []
    for n in nodes():
        for t in ((n.get('text') or ''), (n.get('content-desc') or '')):
            m = re.fullmatch(r'([\d,]+) naira', t.strip())
            if m: found.append((int(re.findall(r'\d+', n.get('bounds'))[1]), int(m.group(1).replace(',', ''))))
    return min(found)[1] if found else None
before = balance(); print('  balance before', before); tap('Add ₦5,000', exact=True)
for _ in range(20):
    now = balance()
    if before is not None and now == before + 5000: break
    time.sleep(1)
else: raise SystemExit(f'the top up never reached the wallet: {before} then {now}')
print('  ₦5,000 is in the wallet'); shot('wallet')
view('bokkumart://rewards'); see('points to spend'); shot('rewards')
view('bokkumart://game'); see('Which costs less')
for i in range(5):
    see(f'Pair {i + 1} of 5')
    nodes_ = [n for n in nodes() if (n.get('content-desc') or '').count(',') >= 1 and n.get('clickable') == 'true' and re.search(r', \d', n.get('content-desc') or '')]
    a = list(map(int, re.findall(r'\d+', nodes_[0].get('bounds'))))
    adb('shell', 'input', 'tap', str((a[0] + a[2]) // 2), str((a[1] + a[3]) // 2)); time.sleep(1.5)
see('of 5', wait=20); see('Back to rewards'); shot('game'); alive(SHOP)
print('Both apps ran with no crash.')
