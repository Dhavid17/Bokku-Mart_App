"""Taps, types and looks at a real Android system."""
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
