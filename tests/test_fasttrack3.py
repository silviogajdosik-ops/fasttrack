"""Regresijski test za fasttrack3. Pokretanje: pip install playwright && python3 tests/test_fasttrack3.py"""
import datetime as D, functools, http.server, json, os, sys, tempfile, threading
from playwright.sync_api import sync_playwright

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
class H(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
srv = http.server.ThreadingHTTPServer(('localhost', 0), functools.partial(H, directory=ROOT))
threading.Thread(target=srv.serve_forever, daemon=True).start()
URL = f'http://localhost:{srv.server_port}/fasttrack3/'
iso = lambda h: (D.datetime.now(D.timezone.utc) - D.timedelta(hours=h)).isoformat(timespec='milliseconds').replace('+00:00', 'Z')
loc = lambda h: (D.datetime.now() - D.timedelta(hours=h)).strftime('%Y-%m-%dT%H:%M')
fails = []
def ok(name, cond, info=''):
    print('OK  ' if cond else 'PAD ', name, '' if cond else info)
    if not cond: fails.append(name)

P = {'name': 'Test', 'age': 40, 'gender': 'Male', 'height': 180}
OLD = {'id': 1, 'startTime': iso(500), 'endTime': iso(476), 'durationMs': 24*3600000, 'startWeight': 85, 'startBodyFat': 22, 'finalWeight': 84, 'finalFat': 21.8,
       'checkins': [{'id': 1, 'datetime': loc(490), 'weight': 85, 'bodyFat': 22}, {'id': 9, 'datetime': loc(900), 'weight': 90, 'bodyFat': 25}]}
def state(h):
    return {'ft_profile': P, 'ft_state': {'startTime': iso(h), 'startWeight': 84, 'startBodyFat': 22}, 'ft_done': OLD, 'ft_history': [OLD],
            'ft_checkins': [{'id': 1, 'datetime': loc(490), 'weight': 85, 'bodyFat': 22}, {'id': 2, 'datetime': loc(h), 'weight': 84, 'bodyFat': 22}, {'id': 3, 'datetime': loc(1), 'weight': 83, 'bodyFat': None}]}

with sync_playwright() as p:
    b = p.chromium.launch()
    errs = []
    def page(data):
        c = b.new_context(viewport={'width': 390, 'height': 844}, accept_downloads=True); g = c.new_page()
        g.on('pageerror', lambda e: errs.append(str(e)))
        g.goto(URL)
        g.evaluate("d=>{localStorage.clear();for(const k in d)localStorage.setItem(k,JSON.stringify(d[k]))}", data)
        g.reload(); g.wait_for_timeout(400); return g
    get = lambda g, k: g.evaluate("k=>JSON.parse(localStorage.getItem(k))", k)
    clk = lambda g, s: g.evaluate("s=>document.querySelector(s).click()", s)
    opened = lambda g, i: g.evaluate("i=>document.getElementById(i).classList.contains('open')", i)
    tab = lambda g, t: clk(g, f'[data-tab={t}]')
    toast = lambda g: g.inner_text('#toast-wrap')

    # 1. gumbi odmah nakon otvaranja
    for s, m in (('#btn-end-fast', 'end-modal'), ('#btn-struggling', 'struggling-modal'), ('#btn-edit-start', 'editstart-modal'), ('#btn-share', 'share-modal')):
        g = page(state(10)); clk(g, s); ok('gumb radi: ' + s, opened(g, m))
    g = page({'ft_profile': P}); clk(g, '#btn-start-fast'); ok('gumb radi: start', opened(g, 'start-modal'))

    # 2. sigurnost
    def start(wt='80', bf='20', safe=True):
        g.fill('#sm-wt', wt); g.fill('#sm-bf', bf); g.set_checked('#sm-safe', safe); clk(g, '#btn-confirm-start'); return get(g, 'ft_state')
    ok('start bez potvrde odbijen', start(safe=False) is None)
    ok('nemoguća težina odbijena', start(wt='850') is None and start(bf='-5') is None)
    ok('nizak BMI odbijen', start(wt='55') is None)
    ok('ispravan start prolazi', bool(start()))
    g = page({'ft_profile': dict(P, age=16)}); clk(g, '#btn-start-fast'); ok('maloljetnik ne može početi', start() is None)
    g = page({}); ok('nema unaprijed upisanih osobnih podataka', g.input_value('#su-name') == '' and g.input_value('#su-age') == '')
    for h, txt in ((10, None), (30, '24 sata'), (50, '48 sati'), (130, 'Javi se liječniku danas')):
        g = page(state(h)); w = g.inner_text('#duration-warning'); ok(f'upozorenje na {h} h', w == '' if txt is None else txt in w, w)
        ok(f'znakovi za prekid vidljivi na {h} h', '112' in g.inner_text('#home-dash'))
    ok('najviše 2 značke za trajanje', {x['id'] for x in get(g, 'ft_badges')} <= {'12h', '24h'}, get(g, 'ft_badges'))
    clk(g, '#btn-struggling'); clk(g, '[data-cat=quit]'); clk(g, '#btn-struggling-end'); ok('podrška vodi na završetak', opened(g, 'end-modal') and not opened(g, 'struggling-modal'))
    g.fill('#em-wt', '82'); g.fill('#em-bf', '21'); clk(g, '#btn-confirm-end'); ok('izvještaj nakon 5 dana upozorava', 'Javi se liječniku danas' in g.inner_text('#report-content'))

    # 3. izvještaj
    g = page(state(10)); tab(g, 'report'); t = g.inner_text('#report-content'); ok('aktivni post ima prednost', t.lstrip('⚡ \n').startswith('Fast In Progress'), t[:60])
    ok('nema null% ni NaN', 'null' not in t and 'NaN' not in t); ok('povijest je i dalje vidljiva', 'Fast #1' in t)
    tab(g, 'home'); clk(g, '#btn-end-fast'); g.fill('#em-wt', '85.5'); g.fill('#em-bf', '22'); clk(g, '#btn-confirm-end')
    t = g.inner_text('#report-content'); ok('dobitak ima plus', '+1.5 kg' in t and '−1.5 kg' not in t and 'BREAKDOWN' not in t.upper(), t[:300])
    ok('zapis sadrži samo svoje unose', len(get(g, 'ft_history')[-1]['checkins']) == 2)

    # 4. promjena početka
    d = state(30); st = d['ft_state']['startTime']
    d['ft_journal'] = [{'fastId': st, 'day': 1, 'datetime': iso(2), 'mood': 3, 'note': 'x<img src=q onerror="window.XSS=1">'}, {'fastId': iso(33), 'day': 1, 'datetime': iso(5), 'mood': 2, 'note': 'staro'}]
    g = page(d)
    def move(h): clk(g, '#btn-edit-start'); g.fill('#est-dt', loc(h)); clk(g, '#btn-confirm-edit-start')
    count = lambda: sorted(x['id'] for x in get(g, 'ft_badges') if x['fastStart'] != 'lifetime')
    move(31); ok('značke se ne udvostručuju', count() == ['12h', '24h'], count())
    ok('početno mjerenje prati početak', any(c['id'] == 2 and c['datetime'] == loc(31) for c in get(g, 'ft_checkins')))
    tab(g, 'checkin'); g.wait_for_timeout(200); ok('dnevnik ostaje vidljiv, i ranije izgubljen zapis', g.locator('.j-entry').count() == 2)
    ok('HTML u bilješci se ne izvršava', g.evaluate('window.XSS') is None and '<img' in g.inner_text('#journal-history'))
    tab(g, 'home'); move(14); ok('preuranjena značka se uklanja', count() == ['12h'], count())

    # 5. sigurnosna kopija
    g.evaluate("localStorage.setItem('ft_gfit','{\"clientId\":\"a\",\"token\":\"TAJNO\"}')"); tab(g, 'data')
    with g.expect_download() as dl: clk(g, '#btn-backup')
    f = os.path.join(tempfile.mkdtemp(), 'k.json'); dl.value.save_as(f); raw = open(f, encoding='utf-8').read()
    ok('kopija bez Google pristupa', 'TAJNO' not in raw)
    snap = lambda: {k: get(g, k) for k in ('ft_profile', 'ft_state', 'ft_checkins', 'ft_history', 'ft_badges', 'ft_journal')}
    before = snap()
    bad = json.loads(raw); bad['data']['ft_checkins'][0]['weight'] = '<img>'
    for name, body in (('oštećena', json.dumps(bad)), ('tuđa', '{"a":1}'), ('nije JSON', 'x')):
        g.set_input_files('#restore-file', {'name': 'x.json', 'mimeType': 'application/json', 'buffer': body.encode()}); g.wait_for_timeout(100)
        ok(f'kopija odbijena: {name}', not opened(g, 'restore-modal') and snap() == before)
    clk(g, '#btn-confirm-reset'); g.wait_for_timeout(400)
    g = page({'ft_profile': dict(P, name='Drugi')}); tab(g, 'data'); g.set_input_files('#restore-file', f); g.wait_for_timeout(100); ok('pita prije zamjene', opened(g, 'restore-modal') and get(g, 'ft_profile')['name'] == 'Drugi')
    clk(g, '#btn-confirm-restore'); g.wait_for_timeout(600); ok('kopija vraća sve', snap() == before)

    # 6. bez interneta, a tuđi spremnici na istoj domeni ostaju
    g = page(state(10)); g.evaluate("caches.open('druga-aplikacija')"); g.evaluate("navigator.serviceWorker.ready.then(()=>1)"); g.wait_for_timeout(500)
    g.evaluate("navigator.serviceWorker.getRegistration().then(r=>r.unregister())"); g.reload(); g.wait_for_timeout(1000)
    ok('tuđi spremnik sačuvan', 'druga-aplikacija' in g.evaluate('caches.keys()'))
    g.reload(); g.context.set_offline(True); g.reload(); g.wait_for_timeout(500)
    ok('radi bez interneta', g.inner_text('#app-ver').startswith('v') and g.locator('#btn-end-fast').count() == 1)
    ok('nema grešaka u konzoli', not errs, errs)
    b.close()
print('\nPALO:' if fails else '\nSVE PROLAZI', fails or ''); sys.exit(bool(fails))
