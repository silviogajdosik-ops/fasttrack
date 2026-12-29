"""Regresijski test za fasttrack3. Pokretanje: pip install playwright && python3 tests/test_fasttrack3.py"""
import datetime as D, functools, http.server, io, json, os, subprocess, sys, tarfile, tempfile, threading
from playwright.sync_api import sync_playwright

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
class H(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
    def end_headers(self):
        self.send_header('Cache-Control', 'no-cache'); super().end_headers()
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
def state(h): # aplikacija početak zapisuje na punu minutu
    st = D.datetime.now().astimezone().replace(second=0, microsecond=0) - D.timedelta(hours=h)
    return {'ft_profile': P, 'ft_state': {'startTime': st.astimezone(D.timezone.utc).strftime('%Y-%m-%dT%H:%M:%S.000Z'), 'startWeight': 84, 'startBodyFat': 22}, 'ft_done': OLD, 'ft_history': [OLD],
            'ft_checkins': [{'id': 1, 'datetime': loc(490), 'weight': 85, 'bodyFat': 22}, {'id': 2, 'datetime': loc(h), 'weight': 84, 'bodyFat': 22}, {'id': 3, 'datetime': loc(1), 'weight': 83, 'bodyFat': None}]}

with sync_playwright() as p:
    b = p.chromium.launch(args=['--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE localhost'])
    errs = []
    def page(data):
        c = b.new_context(viewport={'width': 390, 'height': 844}, accept_downloads=True); g = c.new_page()
        g.on('pageerror', lambda e: errs.append(str(e)))
        g.goto(URL)
        g.evaluate("d=>{localStorage.clear();for(const k in d)localStorage.setItem(k,JSON.stringify(d[k]))}", data)
        g.reload(); g.wait_for_selector('#app-ver:not(:empty)', state='attached'); g.wait_for_timeout(200); return g
    get = lambda g, k: g.evaluate("k=>JSON.parse(localStorage.getItem(k))", k)
    clk = lambda g, s: g.evaluate("s=>document.querySelector(s).click()", s)
    opened = lambda g, i: g.evaluate("i=>document.getElementById(i).classList.contains('open')", i)
    tab = lambda g, t: clk(g, f'[data-tab={t}]')
    toast = lambda g: g.inner_text('#toast-wrap')

    # 1. gumbi odmah nakon otvaranja
    for s, m in (('#btn-end-fast', 'end-modal'), ('#btn-struggling', 'struggling-modal'), ('#btn-edit-start', 'editstart-modal'), ('#btn-share', 'share-modal')):
        g = page(state(10)); g.click(s); ok('gumb radi stvarnim pritiskom: ' + s, opened(g, m))
    g = page({'ft_profile': P}); clk(g, '#btn-start-fast'); ok('gumb radi: start', opened(g, 'start-modal'))

    # 2. sigurnost
    def start(wt='80', bf='20', safe=True, doc=True):
        g.fill('#sm-wt', wt); g.fill('#sm-bf', bf); g.set_checked('#sm-safe', safe); g.set_checked('#sm-doc', doc); clk(g, '#btn-confirm-start'); return get(g, 'ft_state')
    ok('start bez obje potvrde odbijen', start(safe=False) is None and start(doc=False) is None)
    ok('nemoguća težina odbijena', start(wt='850') is None and start(bf='-5') is None)
    ok('nizak BMI odbijen', start(wt='55') is None)
    ok('ispravan start prolazi', bool(start()))
    g = page({'ft_profile': dict(P, age=16)}); clk(g, '#btn-start-fast'); ok('maloljetnik ne može početi', start() is None)
    g = page({}); ok('nema unaprijed upisanih osobnih podataka', g.input_value('#su-name') == '' and g.input_value('#su-age') == '')
    for h, txt in ((10, None), (30, '24 sata'), (50, '48 sati'), (130, 'Javi se liječniku danas')):
        g = page(state(h)); w = g.inner_text('#duration-warning'); ok(f'upozorenje na {h} h', w == '' if txt is None else txt in w, w)
        ok(f'znakovi za prekid vidljivi na {h} h', '112' in g.inner_text('#home-dash'))
    # B3: ništa ne slavi trajanje ni gubitak
    t = g.inner_text('#home-dash'); ok('Home bez značaka, citata i odbrojavanja', not any(x in t for x in ('Badge', 'BADGE', 'quote', ' in ')), t)
    ok('stari aktivni post ne dobiva nagradu ni slavlje', not get(g, 'ft_badges') and g.locator('.badge-unlock-overlay').count() == 0)
    # B1 i B2: završetak stvarnim pritiskom, bez mjerenja
    g.click('#btn-struggling'); g.wait_for_timeout(350); ok('podrška odmah pokazuje 112 i završetak', '112' in g.inner_text('#struggling-modal') and g.is_visible('#btn-struggling-end'))
    g.click('[data-cat=energy]'); ok('slabost znači prekid', 'znak da završiš post' in g.inner_text('#sg-msg'))
    g.click('#btn-struggling-end'); g.wait_for_timeout(350); ok('podrška vodi na završetak', opened(g, 'end-modal') and not opened(g, 'struggling-modal'))
    ok('upozorenje i u prozoru završetka', '112' in g.inner_text('#end-modal')); g.click('#btn-confirm-end'); g.wait_for_timeout(100)
    f = get(g, 'ft_history')[-1]; t = g.inner_text('#report-content')
    ok('post završava bez vage', get(g, 'ft_state') is None and f['finalWeight'] is None and f['finalFat'] is None)
    ok('izvještaj bez mjerenja ne izmišlja', 'nije izmjereno' in t and not any(x in t for x in ('null', 'NaN', 'undefined')), t[:400])
    ok('izvještaj nakon 5 dana upozorava', 'Javi se liječniku danas' in t); g.click('#btn-share-report'); g.wait_for_timeout(100); ok('dijeljenje radi bez mjerenja', opened(g, 'share-modal'))
    g = page(state(60)); g.click('#btn-end-fast'); g.wait_for_timeout(350); g.fill('#em-wt', '850'); g.click('#btn-confirm-end'); g.wait_for_timeout(100)
    ok('pogrešan unos ne sprječava završetak', get(g, 'ft_state') is None and get(g, 'ft_history')[-1]['finalWeight'] is None)
    ok('rizik pri povratku hrani i prije 5 dana', 'pitaj liječnika' in g.inner_text('#report-content'))

    # 3. izvještaj
    g = page(state(10)); tab(g, 'report'); t = g.inner_text('#report-content'); ok('aktivni post ima prednost', t.lstrip('⚡ \n').startswith('Fast In Progress'), t[:60])
    ok('nema null% ni NaN', 'null' not in t and 'NaN' not in t); ok('povijest je i dalje vidljiva', 'Fast #1' in t)
    tab(g, 'home'); clk(g, '#btn-end-fast'); g.fill('#em-wt', '85.5'); g.fill('#em-bf', '22'); clk(g, '#btn-confirm-end')
    t = g.inner_text('#report-content'); ok('dobitak ima plus', '+1.5 kg' in t and '−1.5 kg' not in t and 'BREAKDOWN' not in t.upper(), t[:300])
    ok('zapis sadrži samo svoje unose', len(get(g, 'ft_history')[-1]['checkins']) == 2)
    # B7: isti rezultat u detalju i povijesti
    F = lambda **k: dict(OLD, startWeight=80, startBodyFat=25, checkins=[], **k)
    for name, wt, bf, mast in (('procjena veća od gubitka', 79, 20, '−4.20'), ('gubitak težine, rast masti', 79, 28, '+2.12'), ('dobitak', 82, 25, '+0.50')):
        h = F(finalWeight=wt, finalFat=bf); g = page({'ft_profile': P, 'ft_done': h, 'ft_history': [h]}); tab(g, 'report'); t = g.inner_text('#report-content')
        ok('mast dosljedna: ' + name, t.count(mast + ' kg') == 3 and 'kcal' not in t and 'Actual' not in t, t[:500])
    ok('nema trofeja', '🏆' not in t and 'Best' not in t and 'Record' not in t)

    # 4. promjena početka
    d = state(30); st = d['ft_state']['startTime']
    d['ft_journal'] = [{'fastId': st, 'day': 1, 'datetime': iso(2), 'mood': 3, 'note': 'x<img src=q onerror="window.XSS=1">'}, {'fastId': iso(33), 'day': 1, 'datetime': iso(5), 'mood': 2, 'note': 'staro'}]
    g = page(d)
    def move(h): clk(g, '[data-tab=home]'); clk(g, '#btn-edit-start'); g.fill('#est-dt', h if isinstance(h, str) else loc(h)); clk(g, '#btn-confirm-edit-start')
    notes = lambda: (tab(g, 'checkin'), g.wait_for_timeout(150), g.locator('.j-entry').count())[2]
    for h in (31, 4, 1, 40): # natrag, pa naprijed preko obje bilješke, pa opet natrag
        move(h); ok(f'bilješke ostaju nakon pomaka na {h} h', notes() == 2, notes())
    ok('početno mjerenje prati početak', any(c['id'] == 2 and c['datetime'] == loc(40) for c in get(g, 'ft_checkins')))
    ok('HTML u bilješci se ne izvršava', g.evaluate('window.XSS') is None and '<img' in g.inner_text('#journal-history'))
    # B6: preklapanje i pripadnost
    prev = get(g, 'ft_state')['startTime']; move(490); ok('preklapanje s prošlim postom odbijeno', get(g, 'ft_state')['startTime'] == prev and 'preklapa' in toast(g))
    d = state(5); near = dict(OLD, id=5, startTime=iso(30), endTime=iso(6), checkins=[]); d['ft_history'] = [near]; d['ft_done'] = near
    d['ft_journal'] = [{'fastId': near['startTime'], 'day': 1, 'datetime': iso(3), 'mood': 1, 'note': 'tuđa'}, {'fastId': d['ft_state']['startTime'], 'day': 1, 'datetime': iso(2), 'mood': 1, 'note': 'moja'}]
    d['ft_badges'] = [{'id': '12h', 'earnedAt': 1, 'fastStart': near['startTime']}]
    g = page(d); notes(); ok('tuđa bilješka se ne prisvaja', g.locator('.j-note').all_inner_texts() == ['moja'])
    move(5.9); ok('oznaka i značke drugog posta netaknute', get(g, 'ft_journal')[0]['fastId'] == near['startTime'] and get(g, 'ft_badges') == d['ft_badges'])
    move(6.5); ok('početak prije kraja prošlog posta odbijen', 'preklapa' in toast(g))
    d = state(20); d['ft_checkins'] += [dict(d['ft_checkins'][1], id=77)]; g = page(d); move(19)
    ok('dva moguća početna mjerenja: ne pomiče se nijedno', [c['datetime'] for c in get(g, 'ft_checkins') if c['id'] in (2, 77)] == [loc(20)] * 2)

    # B4: prazan datum
    g = page(state(10)); tab(g, 'checkin'); g.fill('#ci-dt', ''); g.fill('#ci-wt', '80'); g.fill('#ci-bf', '20'); clk(g, '#btn-save-checkin'); ok('mjerenje bez datuma odbijeno', len(get(g, 'ft_checkins')) == 3)
    d = state(10); bad0 = {'id': 50, 'datetime': '', 'weight': 81, 'bodyFat': 20}; d['ft_checkins'].insert(1, bad0); d['ft_history'][0] = dict(OLD, checkins=OLD['checkins'] + [bad0]); d['ft_done'] = d['ft_history'][0]
    d['ft_journal'] = [{'fastId': d['ft_state']['startTime'], 'day': 1, 'datetime': iso(5), 'mood': 2, 'note': 'a'}]; g = page(d); tab(g, 'checkin'); ok('stari zapis vidljiv kao nepoznat datum', 'Nepoznat datum' in g.inner_text('#ci-history'))

    # 5. sigurnosna kopija
    g.evaluate("localStorage.setItem('ft_gfit','{\"clientId\":\"a\",\"token\":\"TAJNO\"}')"); tab(g, 'data')
    with g.expect_download() as dl: clk(g, '#btn-backup')
    f = os.path.join(tempfile.mkdtemp(), 'k.json'); dl.value.save_as(f); raw = open(f, encoding='utf-8').read()
    ok('kopija bez Google pristupa', 'TAJNO' not in raw); ok('kopija sa starim zapisom je obnovljiva', 'je spremljena' in toast(g), toast(g))
    snap = lambda: {k: get(g, k) for k in ('ft_profile', 'ft_state', 'ft_checkins', 'ft_history', 'ft_badges', 'ft_journal')}
    before = snap()
    bad = json.loads(raw); bad['data']['ft_checkins'][0]['weight'] = '<img>'
    def variant(fn): x = json.loads(raw); fn(x); return json.dumps(x)
    def hist(**k): return lambda x: x['data']['ft_history'][0].update(k)
    more = [('bez polja ' + k, variant(lambda x, k=k: x['data'].pop(k))) for k in ('ft_checkins', 'ft_history', 'ft_journal', 'ft_state')] + [
        ('bez verzije', variant(lambda x: x.pop('version'))), ('nemoguća visina', variant(lambda x: x['data']['ft_profile'].update(height=1))),
        ('negativno trajanje', variant(hist(durationMs=-5))), ('trajanje se ne slaže', variant(hist(durationMs=1))),
        ('budući početak', variant(lambda x: x['data']['ft_state'].update(startTime=iso(-50)))), ('početak 3 minute u budućnosti', variant(lambda x: x['data']['ft_state'].update(startTime=iso(-0.05))))]
    for name, body in (*more, ('oštećena', json.dumps(bad)), ('tuđa', '{"a":1}'), ('nije JSON', 'x')):
        g.set_input_files('#restore-file', {'name': 'x.json', 'mimeType': 'application/json', 'buffer': body.encode()}); g.wait_for_timeout(100)
        ok(f'kopija odbijena: {name}', not opened(g, 'restore-modal') and snap() == before)
    clk(g, '#btn-confirm-reset'); g.wait_for_timeout(400)
    g = page({'ft_profile': dict(P, name='Drugi')}); tab(g, 'data'); g.set_input_files('#restore-file', f); g.wait_for_timeout(100); ok('pita prije zamjene', opened(g, 'restore-modal') and get(g, 'ft_profile')['name'] == 'Drugi')
    clk(g, '#btn-confirm-restore'); g.wait_for_timeout(600); ok('kopija vraća sve', snap() == before)

    # neuspio i prekinut upis
    small = snap(); g.evaluate("()=>{window._s=Storage.prototype.setItem;let n=0;Storage.prototype.setItem=function(k,v){if(k!=='ft_restore_undo'&&++n===3)throw new DOMException('x','QuotaExceededError');return _s.call(this,k,v)}}")
    tab(g, 'data'); g.set_input_files('#restore-file', {'name': 'x.json', 'mimeType': 'application/json', 'buffer': variant(lambda x: x['data']['ft_profile'].update(name='Novi')).encode()}); g.wait_for_timeout(100); clk(g, '#btn-confirm-restore'); g.wait_for_timeout(100)
    ok('neuspio upis vraća prijašnje stanje', snap() == small and g.evaluate("localStorage.getItem('ft_restore_undo')") is None and 'sačuvani' in toast(g), toast(g))
    g.evaluate("""()=>{Storage.prototype.setItem=window._s;const u={};for(const k of ['ft_profile','ft_state','ft_checkins','ft_done','ft_history','ft_notif','ft_lphase','ft_badges','ft_struggles','ft_journal'])u[k]=localStorage.getItem(k);
        localStorage.setItem('ft_restore_undo',JSON.stringify(u));localStorage.removeItem('ft_history');localStorage.setItem('ft_profile','{}')}""")
    g.reload(); g.wait_for_timeout(500); ok('prekinuto vraćanje se poništava pri pokretanju', snap() == small)
    # B9: upis trajno ne uspijeva, više pokušaja zaredom, pa oporavak
    orig = snap(); FAIL = "()=>{window._s??=Storage.prototype.setItem;Storage.prototype.setItem=function(k,v){if(k==='ft_history'||k==='ft_journal')throw new DOMException('x','QuotaExceededError');return _s.call(this,k,v)}}"
    g.add_init_script('if(sessionStorage.kvar)(' + FAIL + ')()'); g.evaluate("()=>sessionStorage.kvar=1"); g.evaluate(FAIL)
    other = variant(lambda x: x['data'].update(ft_history=None, ft_journal=[{'fastId': 'a', 'day': 1, 'datetime': iso(1), 'mood': 1, 'note': 'novo'}]))
    undo = lambda: json.loads(get(g, 'ft_restore_undo')['ft_history'])
    tab(g, 'data'); g.set_input_files('#restore-file', {'name': 'x.json', 'mimeType': 'application/json', 'buffer': other.encode()}); g.wait_for_timeout(100); clk(g, '#btn-confirm-restore'); g.wait_for_timeout(100)
    ok('neuspio oporavak zaustavlja aplikaciju', g.is_visible('#recovery') and g.locator('.screen, .overlay').count() == 0 and undo() == orig['ft_history'])
    for i in range(2): g.click('#btn-recover'); g.wait_for_timeout(100)
    ok('ponovni pokušaji ne diraju izvorne podatke', undo() == orig['ft_history'] and 'sačuvani' in toast(g))
    g.reload(); g.wait_for_timeout(400); ok('nakon ponovnog otvaranja ne pokreće se nad djelomičnim stanjem', g.is_visible('#recovery') and undo() == orig['ft_history'])
    e = g.evaluate("async t=>{const m=await import('./app/backup.js?v=3.3.0');try{m.applyBackup(m.parseBackup(t));return 'prošlo'}catch(e){return e.message}}", other)
    ok('novo vraćanje odbijeno dok oporavak nije gotov', 'nije dovršeno' in e and undo() == orig['ft_history'], e)
    with g.expect_download() as dl: g.click('#btn-recovery-save')
    dl.value.save_as(f); ok('prijašnji podaci mogu se spremiti u datoteku', json.load(open(f, encoding='utf-8'))['data']['ft_history'] == orig['ft_history'])
    g.evaluate("()=>{delete sessionStorage.kvar;Storage.prototype.setItem=_s}"); g.click('#btn-recover'); g.wait_for_timeout(700)
    ok('oporavak vraća sve kad prostor postoji', snap() == orig and g.evaluate("localStorage.getItem('ft_restore_undo')") is None and g.is_visible('#main-app'))

    # B5: sat pomaknut unatrag tijekom posta, i staro negativno trajanje
    # stvaran slijed: start i mjerenje u 16:03, prošli post do 16:02, sat vraćen na 16:00
    CLK = lambda t: "()=>{const R=window._D??=Date,off=R.parse('%s')-R.now();window.Date=class extends R{constructor(...a){a.length?super(...a):super(R.now()+off)}static now(){return R.now()+off}}}" % t
    L = lambda hm: D.datetime.strptime('2026-12-28 ' + hm, '%Y-%m-%d %H:%M').astimezone(D.timezone.utc).strftime('%Y-%m-%dT%H:%M:%S.000Z')
    prevf = dict(OLD, id=8, startTime=L('02:02'), endTime=L('16:02'), durationMs=14*3600000, checkins=[])
    g = page({'ft_profile': P, 'ft_state': {'startTime': L('16:03'), 'startWeight': 84, 'startBodyFat': 22, 'startCheckinId': 2}, 'ft_done': prevf, 'ft_history': [prevf],
              'ft_checkins': [{'id': 2, 'datetime': '2026-12-28T16:03', 'weight': 84, 'bodyFat': 22}], 'ft_journal': [{'fastId': L('16:03'), 'day': 1, 'datetime': L('16:03'), 'mood': 1, 'note': 'n'}]})
    ci, jo = get(g, 'ft_checkins'), get(g, 'ft_journal'); g.evaluate(CLK(L('16:00'))); g.evaluate("document.dispatchEvent(new Event('x'))"); g.wait_for_timeout(1200)
    ok('brojač nije negativan', '-' not in g.inner_text('.timer-row'))
    tab(g, 'data'); clk(g, '#btn-backup'); g.wait_for_timeout(50); ok('izvoz uz početak ispred sata to jasno kaže', 'Popravi sat' in toast(g), toast(g))
    RT = "async()=>{const m=await import('./app/backup.js?v=3.3.0');const b=m.createBackup();m.parseBackup(b.text);return b.restorable}"
    tab(g, 'home'); clk(g, '#btn-end-fast'); clk(g, '#btn-confirm-end'); g.wait_for_timeout(100); h = get(g, 'ft_history')[-1]; t = g.inner_text('#report-content')
    ok('završetak uz pomaknut sat čuva izvorni početak', get(g, 'ft_state') is None and h['startTime'] == L('16:03') and h['durationMs'] == 0 and h['original']['endTime'].startswith(L('16:00')[:16]), h)
    ok('mjerenje i bilješka netaknuti', get(g, 'ft_checkins') == ci and get(g, 'ft_journal') == jo and h['checkins'] == ci)
    ok('korisnik zna da trajanje nije pouzdano', 'nije pouzdano' in toast(g) and 'nije pouzdano' in t and 'nepoznato' in t and 'duljeg od jednog dana' in t)
    ok('prošli post ispred sata netaknut, kopija obnovljiva', get(g, 'ft_history')[0] == prevf and g.evaluate(RT))
    # sat pomaknut između odabira kopije i potvrde
    g = page(state(1)); keep = snap(); r2 = g.evaluate("async t=>{const m=await import('./app/backup.js?v=3.3.0');const b=m.parseBackup(m.createBackup().text);const R=Date;window.Date=class extends R{static now(){return R.now()-2*3600000}};try{m.applyBackup(b);return 'prošlo'}catch(e){return e.message}finally{window.Date=R}}", None)
    ok('vrijeme se provjerava i pri samoj zamjeni', 'budućnosti' in r2 and snap() == keep, r2)
    neg = dict(OLD, endTime=iso(501), durationMs=-3600000); g = page({'ft_profile': P, 'ft_done': neg, 'ft_history': [neg]}); ok('staro negativno trajanje popravljeno uz sačuvan izvornik', g.evaluate(RT) and get(g, 'ft_history')[0]['original']['durationMs'] == -3600000)

    # zbroj bez mjerenja
    A = dict(OLD, finalWeight=None, finalFat=None); g = page({'ft_profile': P, 'ft_done': A, 'ft_history': [A]}); tab(g, 'report'); t = g.inner_text('#report-content'); ok('bez mjerenja nema zbroja 0,00', '0.00 kg' not in t)
    g = page({'ft_profile': P, 'ft_done': A, 'ft_history': [OLD, dict(A, id=2)]}); tab(g, 'report'); ok('djelomičan zbroj navodi pokrivenost', '(1 od 2)' in g.inner_text('#report-content'))

    g = page({'ft_profile': dict(P, height=1)}); clk(g, '#btn-start-fast'); ok('nemoguća visina blokira početak', start(wt='40') is None)

    # 6. bez interneta, a tuđi spremnici na istoj domeni ostaju
    g = page(state(10)); g.evaluate("caches.open('druga-aplikacija')"); g.evaluate("navigator.serviceWorker.ready.then(()=>1)"); g.wait_for_timeout(500)
    g.evaluate('navigator.serviceWorker.getRegistration().then(r=>r.unregister())'); g.reload(); g.wait_for_timeout(1000)
    ok('tuđi spremnik sačuvan', 'druga-aplikacija' in g.evaluate('caches.keys()'))
    g.reload(); g.context.set_offline(True); g.reload(); g.wait_for_timeout(500)
    ok('radi bez interneta', g.inner_text('#app-ver') == 'v3.3.0' and g.locator('#btn-end-fast').count() == 1)

    # 7. stvarna nadogradnja s 3.2.0 (commit 5f462ef) na istoj adresi, sa starim service workerom
    try: tar = subprocess.check_output(['git', '-C', ROOT, 'archive', '5f462ef', 'fasttrack3'])
    except subprocess.CalledProcessError: tar = None; ok('potreban commit 5f462ef (git fetch --unshallow)', False)
    if tar:
        site = tempfile.mkdtemp(); tarfile.open(fileobj=io.BytesIO(tar)).extractall(os.path.join(site, 'staro'), filter='data')
        app = os.path.join(site, 'fasttrack'); os.symlink(os.path.join(site, 'staro'), app)
        srv2 = http.server.ThreadingHTTPServer(('localhost', 0), functools.partial(H, directory=site)); threading.Thread(target=srv2.serve_forever, daemon=True).start()
        c = b.new_context(viewport={'width': 390, 'height': 844}); g = c.new_page(); g.on('pageerror', lambda e: errs.append('nadogradnja: ' + str(e)))
        loads = []; g.on('load', lambda _: loads.append(1))
        g.goto(f'http://localhost:{srv2.server_port}/fasttrack/fasttrack3/'); g.evaluate("d=>{for(const k in d)localStorage.setItem(k,JSON.stringify(d[k]))}", state(30))
        g.evaluate('navigator.serviceWorker.ready.then(()=>1)'); g.wait_for_timeout(500); g.evaluate("caches.open('druga-aplikacija')"); g.reload(); g.wait_for_timeout(500)
        ok('polazi se od aktivne v3.2.0', g.inner_text('#app-ver') == 'v3.2.0' and g.evaluate('!!navigator.serviceWorker.controller'))
        before = {k: get(g, k) for k in ('ft_profile', 'ft_state', 'ft_checkins', 'ft_history')}
        os.remove(app); os.symlink(ROOT, app); loads.clear(); g.reload()
        g.wait_for_function("document.documentElement.dataset.version==='3.3.0' && document.getElementById('app-ver')?.textContent==='v3.3.0'", timeout=20000); g.wait_for_timeout(1500)
        ok('nova verzija u jednom otvaranju, bez petlje', len(loads) == 2, loads)
        ok('podaci sačuvani', all(get(g, k) == v for k, v in before.items()))
        ks = g.evaluate('caches.keys()'); ok('samo novi i tuđi spremnik', sorted(ks) == ['druga-aplikacija', 'ft3-v3.3.0'], ks)
        g.click('#btn-end-fast'); g.wait_for_timeout(350); ok('gumbi rade nakon nadogradnje', opened(g, 'end-modal'))
        c.set_offline(True); g.reload(); g.wait_for_timeout(700); ok('bez interneta nakon nadogradnje', g.inner_text('#app-ver') == 'v3.3.0' and g.is_visible('#btn-end-fast'))
        r = g.evaluate("fetch('js/main.js?v=3.2').then(()=>'posluženo',()=>'odbijeno')"); ok('stara oznaka ne dobiva novi kod iz spremnika', r == 'odbijeno', r)

        # B8: preglednik ima spremljen dio modula v3.2.0, a jedan (ili sve osim main.js) dobije s mreže
        OLDDIR = os.path.join(site, 'staro', 'fasttrack3'); mods = sorted(os.listdir(os.path.join(OLDDIR, 'js')))
        class Mix(H):
            fresh = None # None: sve staro
            def translate_path(self, path):
                name, _, q = path.partition('?'); rel = name.split('/fasttrack/fasttrack3/')[-1]
                old = Mix.fresh is None or (q in ('v=3.2', 'v=3.0') and rel.startswith('js/') and os.path.basename(rel) not in Mix.fresh)
                return os.path.join(OLDDIR if old else os.path.join(ROOT, 'fasttrack3'), rel or 'index.html')
        srv3 = http.server.ThreadingHTTPServer(('localhost', 0), Mix); threading.Thread(target=srv3.serve_forever, daemon=True).start()
        U3 = f'http://localhost:{srv3.server_port}/fasttrack/fasttrack3/'
        for name, fresh in [(m, {m}) for m in mods] + [('sve osim main.js', set(mods) - {'main.js'})]:
            Mix.fresh = None; c = b.new_context(viewport={'width': 390, 'height': 844}); g = c.new_page(); e2 = []; g.on('pageerror', lambda e: e2.append(str(e)))
            g.goto(U3); g.evaluate("d=>{for(const k in d)localStorage.setItem(k,JSON.stringify(d[k]))}", state(30)); g.evaluate('navigator.serviceWorker.ready.then(()=>1)'); g.wait_for_timeout(300); g.reload(); g.wait_for_timeout(300)
            st = {k: get(g, k) for k in ('ft_profile', 'ft_state', 'ft_checkins', 'ft_history')}; n = []; g.on('load', lambda _: n.append(1)); Mix.fresh = fresh; g.reload()
            try: g.wait_for_function("document.getElementById('app-ver')?.textContent==='v3.3.0'", timeout=15000); done = True
            except Exception: done = False
            g.wait_for_timeout(300); ok('djelomično spremljena v3.2.0, novo: ' + name, done and len(n) == 2 and not e2 and all(get(g, k) == v for k, v in st.items()) and g.is_visible('#btn-end-fast'), (done, len(n), e2)); c.close()
    ok('nema grešaka u konzoli', not errs, errs)
    b.close()
print('\nPALO:' if fails else '\nSVE PROLAZI', fails or ''); sys.exit(bool(fails))
