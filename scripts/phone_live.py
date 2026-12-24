"""Installs both live apps, makes a real account on the live server, buys something, then deletes the account."""
import json, os, re, secrets, time, urllib.error, urllib.request

from phone_kit import *

API, INBOX = os.environ['API_URL'], 'https://api.mail.tm'

def call(url, body=None, token=None):
    h = {'content-type': 'application/json', 'user-agent': 'bokku-phone-test'}
    if token: h['authorization'] = f'Bearer {token}'
    q = urllib.request.Request(url, None if body is None else json.dumps(body).encode(), h)
    return json.load(urllib.request.urlopen(q, timeout=30))

word = 'Plantain4' + secrets.token_hex(5)

def make_inbox():
    # The free inbox service turns some requests down, so try a few times and say why.
    for i in range(6):
        for d in call(INBOX + '/domains')['hydra:member']:
            if not d.get('isActive', True): continue
            address = f"phone{secrets.token_hex(5)}@{d['domain']}"
            try:
                call(INBOX + '/accounts', {'address': address, 'password': word})
                return address, call(INBOX + '/token', {'address': address, 'password': word})['token']
            except urllib.error.HTTPError as e:
                print('  inbox refused:', e.code, e.read()[:200])
        time.sleep(5 + 5 * i)
    # The throwaway inbox is someone else's free service. When it is down, say so plainly
    # and skip this check, so the APKs are not marked broken for a problem outside them.
    print('::warning::Live phone test skipped: the free inbox service (mail.tm) would not make an address.')
    raise SystemExit(0)

mail, key = make_inbox()

def code():
    for _ in range(40):
        for m in call(INBOX + '/messages', token=key)['hydra:member'][:1]:
            full = call(f"{INBOX}/messages/{m['id']}", token=key)
            c = re.search(r'(?<![\d#])(\d{6})(?!\d)', full.get('text') or '')
            if c: return c[1]
        time.sleep(3)
    raise SystemExit('no email came')

def field(label, text):
    for _ in range(20):
        for n in nodes():
            if n.get('class', '').endswith('EditText') and label in (n.get('content-desc') or '') + (n.get('text') or ''):
                a = list(map(int, re.findall(r'\d+', n.get('bounds'))))
                adb('shell', 'input', 'tap', str((a[0] + a[2]) // 2), str((a[1] + a[3]) // 2)); time.sleep(1)
                adb('shell', 'input', 'text', text); time.sleep(1)
                adb('shell', 'input', 'keyevent', '111'); time.sleep(1)
                return
        time.sleep(1)
    shot('nofield'); raise SystemExit(f'no field {label}')

def press(words):
    for _ in range(5):
        if find(words, True): break
        adb('shell', 'input', 'swipe', '500', '1500', '500', '1000', '300'); time.sleep(1)
    tap(words, exact=True)

for p in (SHOP, STAFF): adb('uninstall', p, check=False)
adb('logcat', '-c')
for a in ('shopper', 'staff'): print(a, adb('install', f'{apks}/bokku-{a}-emulator.apk').strip())

print('Live shopper')
adb('shell', 'monkey', '-p', SHOP, '-c', 'android.intent.category.LAUNCHER', '1')
see('We tell you before the milk finishes', wait=90); tap('Skip', exact=True); tap('Continue', exact=True); see('What should we call you'); tap('Not now', exact=True); time.sleep(3); shot('live-home')
tap('Family loaf'); tap('Add to basket'); tap('See basket'); see('1 item from')
see('This is a demo') if find('This is a demo') else None
tap('Pay and get pass'); see('You need one to pay'); shot('live-signin')
press('Make an account'); field('First name', 'Phone'); field('Email', mail); field('New password', word); press('Make my account')
see('Check your email', wait=40); shot('live-code')
field('6 digit code', code()); press('Confirm email'); time.sleep(3)
see('1 item from', wait=40); shot('live-basket'); print('  signed in and back at the basket')
tap('Pay and get pass'); see('Show this at the door', wait=40); time.sleep(1); shot('live-pass'); alive(SHOP)
adb('shell', 'am', 'force-stop', SHOP); time.sleep(1)
adb('shell', f"am start -a android.intent.action.VIEW -d 'bokkumart://account'"); see(mail, wait=60); shot('live-account'); print('  still signed in after a restart')

print('Live staff')
adb('shell', 'monkey', '-p', STAFF, '-c', 'android.intent.category.LAUNCHER', '1')
see('For store staff', wait=90); field('Email', mail); field('Password', word); press('Sign in')
see('not on a store team', wait=40); shot('live-staff'); alive(STAFF)

token = call(API + '/account/in', {'email': mail, 'password': word})['token']
call(API + '/ask/delete_my_account', {}, token)
print('Both live apps worked against the live server. The test account is deleted.')
