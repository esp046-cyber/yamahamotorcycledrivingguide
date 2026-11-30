/* Rider features, part 1: settings, language, search, battery, haptics, wake lock
   and the emergency tools (GPS SOS, ICE card, speech, torch/strobe, incident log, parked bike). */
(() => {
  'use strict';
  const Y = window.YMG;
  if (!Y) return;
  const { $, $$, esc, icon, store, toast } = Y;

  const K = {
    glove: 'ymg-glove', haptics: 'ymg-haptics', lang: 'ymg-lang', lowpower: 'ymg-lowpower', autolow: 'ymg-autolow',
    bike: 'ymg-bike', ice: 'ymg-ice', parked: 'ymg-parked', lastpos: 'ymg-lastpos', wake: 'ymg-wake', incident: 'ymg-incident'
  };
  const root = document.documentElement;
  const isIOS = /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const mount = (n) => $(`[data-mount="${n}"]`);
  const bikeById = (id) => Y.MODELS.find((m) => m.id === id);
  const myBike = () => bikeById(store.get(K.bike, null));
  const tel = (s) => String(s || '').replace(/[^\d+]/g, '');
  const validPhone = (s) => /^[+\d][\d\s\-()]{5,19}$/.test(s);
  const fmtCoord = (p) => `${p.lat.toFixed(6)}, ${p.lon.toFixed(6)}`;
  const mapsLink = (p) => `https://www.google.com/maps?q=${p.lat.toFixed(6)},${p.lon.toFixed(6)}`;
  const ago = (t) => {
    const m = Math.max(0, Math.round((Date.now() - t) / 60000));
    if (m < 1) return 'just now';
    if (m < 60) return `${m} min ago`;
    const h = Math.round(m / 60);
    return h < 48 ? `${h} h ago` : `${Math.round(h / 24)} days ago`;
  };
  let lang = store.get(K.lang, 'en') === 'fil' ? 'fil' : 'en';

  /* ---------- shared helpers exposed to guide-tools.js ---------- */
  function sheet(title, render, onClose) {
    Y.openModal({ title, html: '<div class="sheet-body" id="sheet-body"></div>', actions: [], onClose });
    const body = $('#sheet-body');
    render(body);
    return body;
  }
  async function copyText(text) {
    try { await navigator.clipboard.writeText(text); return true; } catch (e) {
      const ta = document.createElement('textarea');
      ta.value = text; ta.style.cssText = 'position:fixed;opacity:0';
      document.body.appendChild(ta); ta.select();
      let ok = false;
      try { ok = document.execCommand('copy'); } catch (e2) { ok = false; }
      ta.remove();
      return ok;
    }
  }
  function download(name, text, type) {
    const url = URL.createObjectURL(new Blob([text], { type: type || 'text/plain' }));
    const a = document.createElement('a');
    a.href = url; a.download = name;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
  }
  function switchRow(id, title, desc) {
    return `<label class="switch-row" for="${id}"><span><strong>${esc(title)}</strong><small>${esc(desc)}</small></span><input type="checkbox" role="switch" id="${id}"></label>`;
  }
  function accItem(id, title, bodyHTML, opts = {}) {
    const el = document.createElement('article');
    el.className = 'acc-item' + (opts.danger ? ' acc-danger' : '');
    el.innerHTML = `<h2><button class="acc-btn" type="button" aria-expanded="${opts.open ? 'true' : 'false'}" aria-controls="acc-${id}" id="accb-${id}"><span>${esc(title)}</span>${icon('i-chevron', 22)}</button></h2>
      <div class="acc-panel" id="acc-${id}" role="region" aria-labelledby="accb-${id}" ${opts.open ? '' : 'hidden'}>${bodyHTML}</div>`;
    return el;
  }
  const hap = (pattern) => {
    if (!store.get(K.haptics, true)) return;
    try { if (navigator.vibrate) navigator.vibrate(pattern || 10); } catch (e) { /* unsupported */ }
  };
  function getPos() {
    return new Promise((res, rej) => {
      if (!navigator.geolocation) { rej({ code: 0 }); return; }
      navigator.geolocation.getCurrentPosition((p) => {
        const pos = { lat: p.coords.latitude, lon: p.coords.longitude, acc: Math.round(p.coords.accuracy), t: Date.now() };
        store.set(K.lastpos, pos);
        res(pos);
      }, (e) => rej(e), { enableHighAccuracy: true, timeout: 15000, maximumAge: 10000 });
    });
  }
  Object.assign(Y, { torchOff, K, sheet, copyText, download, switchRow, accItem, hap, getPos, mount, myBike, bikeById, tel, validPhone, fmtCoord, mapsLink, ago, isIOS, getLang: () => lang });

  /* ---------- haptics on taps ---------- */
  document.addEventListener('click', (e) => {
    const t = e.target.closest('.btn, .chip, .icon-btn, [role="tab"], .sos-tile');
    if (!t) return;
    hap(8);
    if (!navigator.vibrate) { t.classList.remove('press-ring'); void t.offsetWidth; t.classList.add('press-ring'); setTimeout(() => t.classList.remove('press-ring'), 130); }
  }, true);
  document.addEventListener('change', (e) => {
    if (e.target.matches('#tclocs-list input[data-item]')) hap(e.target.checked ? 14 : [8, 40, 8]);
  });

  /* ---------- screen wake lock ---------- */
  let wakeLock = null;
  let forceWake = 0;
  const wakeWanted = () => store.get(K.wake, false) || forceWake > 0;
  async function acquireWake() {
    if (!('wakeLock' in navigator)) return false;
    try {
      wakeLock = await navigator.wakeLock.request('screen');
      wakeLock.addEventListener('release', () => { wakeLock = null; });
      return true;
    } catch (e) { return false; }
  }
  function releaseWake() { if (wakeLock) { wakeLock.release().catch(() => {}); wakeLock = null; } }
  async function syncWake() { if (wakeWanted()) { if (!wakeLock) await acquireWake(); } else releaseWake(); }
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && wakeWanted() && !wakeLock) acquireWake(); });
  function wakeToggleHTML() {
    const ok = 'wakeLock' in navigator;
    return `<label class="switch-row" for=""><span><strong>Keep screen awake</strong><small>${ok ? 'The display will not lock while you work.' : 'Not supported in this browser.'}</small></span><input type="checkbox" role="switch" data-wake ${ok ? '' : 'disabled'}></label>`;
  }
  function syncWakeUI() { $$('[data-wake]').forEach((c) => { c.checked = !!store.get(K.wake, false); }); }
  document.addEventListener('change', async (e) => {
    const c = e.target.closest('[data-wake]');
    if (!c) return;
    store.set(K.wake, c.checked);
    syncWakeUI();
    await syncWake();
    if (c.checked && !wakeLock) toast('Could not keep the screen awake here.', { timeout: 3000 });
  });
  const forceWakeOn = () => { forceWake++; syncWake(); };
  const forceWakeOff = () => { forceWake = Math.max(0, forceWake - 1); syncWake(); };

  /* ---------- glove mode / low-power / language ---------- */
  const gloveBtn = $('#glove-btn');
  function setGlove(on, announce) {
    root.classList.toggle('glove', !!on);
    store.set(K.glove, !!on);
    gloveBtn.setAttribute('aria-pressed', String(!!on));
    gloveBtn.setAttribute('aria-label', `Glove mode: ${on ? 'on' : 'off'}`);
    gloveBtn.classList.toggle('is-on', !!on);
    $$('#set-glove').forEach((c) => { c.checked = !!on; });
    if (announce) toast(`Glove mode ${on ? 'on: larger buttons' : 'off'}`, { timeout: 1800 });
  }
  gloveBtn.addEventListener('click', () => setGlove(!root.classList.contains('glove'), true));
  setGlove(!!store.get(K.glove, false), false);

  function setLowPower(on) {
    root.classList.toggle('lowpower', !!on);
    store.set(K.lowpower, !!on);
    $$('[data-lowpower]').forEach((c) => { c.checked = !!on; });
  }
  document.addEventListener('change', (e) => { const c = e.target.closest('[data-lowpower]'); if (c) setLowPower(c.checked); });
  setLowPower(!!store.get(K.lowpower, false));

  let autoLowShown = false;
  async function initBattery() {
    if (!navigator.getBattery) return;
    try {
      const b = await navigator.getBattery();
      const check = () => {
        if (!store.get(K.autolow, true) || autoLowShown) return;
        if (b.level <= 0.2 && !b.charging && !root.classList.contains('lowpower') && location.hash.startsWith('#emergency')) {
          autoLowShown = true;
          setLowPower(true);
          toast(`Battery at ${Math.round(b.level * 100)}%: low battery mode is on.`, { timeout: 7000, action: { label: 'Undo', run: () => setLowPower(false) } });
        }
      };
      b.addEventListener('levelchange', check);
      b.addEventListener('chargingchange', check);
      window.addEventListener('hashchange', check);
      check();
    } catch (e) { /* Battery Status API not available */ }
  }
  initBattery();

  /* ---------- bike profile ---------- */
  function setBike(id) {
    const m = bikeById(id);
    if (m) { store.set(K.bike, m.id); Y.setClass(m.cls); } else store.del && localStorage.removeItem(K.bike);
    document.dispatchEvent(new CustomEvent('ymg:bike'));
  }
  Y.setBike = setBike;
  const bikeOptions = () => Y.MODELS.map((m) => `<option value="${m.id}">${esc(m.name)}</option>`).join('');

  /* ---------- Settings sheet ---------- */
  function openSettings() {
    sheet('Settings', (b) => {
      b.innerHTML = `
        <div class="field"><label for="set-bike">My Yamaha bike</label><select id="set-bike"><option value="">Not set</option>${bikeOptions()}</select></div>
        <div class="field"><label for="set-theme">Display mode</label><select id="set-theme"><option value="system">System</option><option value="light">Light</option><option value="dark">Dark</option><option value="sunlight">Sunlight high-contrast</option></select></div>
        <div class="field"><label for="set-lang">Language</label><select id="set-lang"><option value="en">English</option><option value="fil">Filipino / Taglish</option></select></div>
        ${switchRow('set-glove', 'Glove mode', 'Bigger buttons (56 px and up) for riding gloves')}
        ${switchRow('set-haptics', 'Haptic feedback', 'Short vibration on taps (Android; not available on iPhone)')}
        ${switchRow('set-lowpower', 'Low battery mode', 'Dark, minimal view with SOS first')}
        ${switchRow('set-autolow', 'Switch on automatically at 20% battery', 'Only where the browser reports battery level')}
        <div class="btn-row"><button type="button" class="btn btn-secondary" id="set-device">Device check</button><button type="button" class="btn btn-secondary" id="set-backup">Backup &amp; restore</button></div>
        <p class="muted small">Everything you enter in this guide is stored on this device only.</p>`;
      $('#set-device').addEventListener('click', () => Y.openDeviceCheck && Y.openDeviceCheck());
      $('#set-backup').addEventListener('click', () => Y.openBackup && Y.openBackup());
      $('#set-bike').value = store.get(K.bike, '') || '';
      $('#set-theme').value = Y.getTheme();
      $('#set-lang').value = lang;
      $('#set-glove').checked = root.classList.contains('glove');
      $('#set-haptics').checked = !!store.get(K.haptics, true);
      $('#set-lowpower').checked = root.classList.contains('lowpower');
      $('#set-autolow').checked = !!store.get(K.autolow, true);
      $('#set-bike').addEventListener('change', (e) => setBike(e.target.value));
      $('#set-theme').addEventListener('change', (e) => Y.setTheme(e.target.value));
      $('#set-lang').addEventListener('change', (e) => setLang(e.target.value));
      $('#set-glove').addEventListener('change', (e) => setGlove(e.target.checked, false));
      $('#set-haptics').addEventListener('change', (e) => { store.set(K.haptics, e.target.checked); if (e.target.checked) hap(20); });
      $('#set-lowpower').addEventListener('change', (e) => setLowPower(e.target.checked));
      $('#set-autolow').addEventListener('change', (e) => store.set(K.autolow, e.target.checked));
    });
  }
  $('#settings-btn').addEventListener('click', openSettings);
  Y.openSettings = openSettings;

  /* ---------- Language (English / Filipino) ---------- */
  const FIL = {
    sidebar: ['Simula', 'Teknik sa Pagmamaneho', 'Kalsada at Panahon', 'Pre-Ride T-CLOCS', 'Modelo at PSI ng Gulong', 'Tulong sa Emergency'],
    bottom: ['Simula', 'Takbo', 'Tsek', 'Modelo', 'SOS'],
    groups: { t: 'Gulong at Rim', c: 'Mga Kontrol', l: 'Ilaw at Kuryente', o: 'Langis, Coolant at Likido', ch: 'Chassis, Kadena at CVT Belt', s: 'Mga Stand', r: 'Kahandaan ng Rider' },
    tags: { 'Manual only': 'Manual lang', 'CVT scooters': 'CVT na scooter', 'Liquid-cooled models': 'Liquid-cooled na modelo', 'Spoked wheels (e.g. WR155R)': 'Spoked na gulong (hal. WR155R)' },
    items: {
      t1: ['Tama ang presyon ng gulong (malamig) ayon sa placard', 'Tingnan ang solo at angkas na halaga sa Modelo at PSI ng Gulong. Gumamit ng maaasahang gauge.'],
      t2: ['Lalim ng gulong (tread) at edad ng goma', 'Hindi pa abot ang wear indicator at walang bitak. Palitan ang gulong na lampas 5 taon.'],
      t3: ['Walang pako, hiwa, umbok o sira sa gilid', 'Paikutin ang gulong at tingnan ang buong paligid.'],
      t4: ['Tuwid ang rim at may takip ang balbula', 'Walang bukol at hindi umaalog kapag pinaikot.'],
      t5: ['Mahigpit ang mga spoke, walang luwag o putol', 'Katukin ang bawat spoke: mapurol ang tunog kapag maluwag.'],
      c1: ['Maayos gumalaw at bumabalik ang throttle', 'May 3-5 mm na luwag sa grip; hindi dumidikit sa kahit anong liko ng manibela.'],
      c2: ['Matigas ang pakiramdam ng harap at likurang preno', 'Hindi malambot; pare-pareho ang takbo ng lever; hindi pa ubos ang brake pad.'],
      c3: ['Tama ang luwag at makinis ang clutch lever', 'Hindi sira ang cable; ganap na bumabalik ang lever.'],
      c4: ['Gumagana at bumabalik ang gear shift lever', 'Subukan ang 1-N-2-3 habang patay ang makina at nakatayo ang motor.'],
      c5: ['Umiikot ang manibela mula kaliwa hanggang kanan nang walang bara', 'Walang naiipit o hinihilang cable o wire.'],
      c6: ['Gumagana ang kill switch at starter', 'Mahigpit at malinaw ang mga salamin.'],
      l1: ['Gumagana ang headlight (low at high beam)', 'Malinis ang lens at tama ang direksyon.'],
      l2: ['Gumagana ang tail light at brake light sa magkabilang lever', 'Subukan ang bawat lever nang hiwalay.'],
      l3: ['Tama ang kislap ng signal light at hazard', 'Magkabilang panig; hindi mabilis ang kislap.'],
      l4: ['Gumagana ang busina at walang babala sa dashboard', 'Natatapos ang self-check; walang ilaw ng ABS, FI o TCS na may sira.'],
      l5: ['Malakas ang baterya ng Smart Key / Y-Connect (kung mayroon)', 'Nakikilala ang susi sa switch; palitan nang maaga ang mahinang baterya.'],
      o1: ['Tama ang antas ng langis ng makina', 'Patayo at patag ang motor; basahin ang sight window o dipstick ayon sa manual.'],
      o2: ['Nasa pagitan ng MIN at MAX ang coolant (malamig)', 'Para lang sa liquid-cooled. Huwag buksan ang takip kapag mainit.'],
      o3: ['Tama ang brake fluid at walang tagas', 'Higit sa MIN ang reservoir; tuyo ang hose at caliper.'],
      o4: ['May sapat na gasolina, sarado ang takip, walang tagas', 'Gamitin ang grado ng gasolina sa talaan ng Modelo.'],
      o5: ['Walang tagas na langis sa ilalim ng motor', 'Tingnan ang lupa at ang final-drive housing.'],
      ch1: ['Tama ang luwag ng kadena, malinis at may lubricant', 'Sukatin sa pinakamahigpit na bahagi; walang kalawang o matigas na link.'],
      ch2: ['Hindi sira o hukot ang sprocket', 'Pantay ang ngipin; secure ang chain guard.'],
      ch3: ['Makinis ang arangkada ng CVT, walang uga o dulas', 'Sa shop sinusuri ang belt sa takdang service. Iulat ang panginginig o ugong.'],
      ch4: ['Malinis at tuyo ang air duct at case ng CVT', 'Walang tubig, putik o dumi, lalo na pagkatapos ng baha o malakas na ulan.'],
      ch5: ['Isang beses lang tumatalbog ang suspension; walang tagas ang fork at shock', 'Itakda ang rear preload ayon sa karga (solo o angkas).'],
      ch6: ['Mahigpit ang axle nut, turnilyo at katawan ng motor', 'Walang kumakalampag o nakabitin.'],
      s1: ['Buong bumabalik ang side stand', 'Hindi bumababa dahil sa vibration.'],
      s2: ['Gumagana ang side-stand cut-off switch', 'Hindi tatakbo ang makina na may gear kapag nakababa ang stand (ayon sa manual).'],
      s3: ['Kumakapit at bumabalik ang center stand (kung mayroon)', 'Matigas ang spring; walang baluktot na paa.'],
      r1: ['Sertipikado ang helmet, nakakabit ang strap, malinis ang visor', 'Siksik ang sukat; walang luwag na padding.'],
      r2: ['Guwantes, jacket na may armor, mahabang pantalon, saradong sapatos', 'Magdagdag ng rain gear at reflective strips para sa ulan o gabi.'],
      r3: ['Dala ang lisensya at rehistro', 'Charged ang telepono; naka-save ang emergency number.']
    },
    accTitles: {
      steps: 'Mga hakbang sa emergency', blowout: 'Pumutok o biglang flat ang gulong', fade: 'Brake fade (malambot o mahina ang preno)',
      hydro: 'Hydroplaning (dumudulas sa tubig)', smart: 'Pag-start kapag patay ang baterya ng Smart Key', warn: 'Mga babala at indicator', wontstart: 'Ayaw mag-start / namatay sa tubig'
    },
    lists: {
      '#acc-steps': [
        '<strong>Umalis sa daloy ng trapiko.</strong> Dahan-dahang bumagal at pumunta sa ligtas na gilid o labas ng kalsada. Buksan ang hazard lights.',
        '<strong>Patayin ang makina</strong> at ilagay ang motor sa stand sa matigas na lupa.',
        '<strong>Maging kita.</strong> Tumayo palayo sa sasakyan, sa likod ng harang, at gumamit ng reflective vest o warning triangle kung mayroon.',
        '<strong>Tingnan ang sarili at ang iba.</strong> Huwag galawin ang may posibleng pinsala sa leeg o likod. Huwag tanggalin ang helmet maliban kung nakaharang ito sa paghinga.',
        '<strong>Tumawag ng tulong.</strong> I-dial ang lokal na emergency number (911 sa Pilipinas at US, 112 sa EU at maraming bansa).',
        '<strong>Itala ang detalye.</strong> Kumuha ng larawan, isulat ang plaka at kunin ang contact ng mga saksi.',
        '<strong>Huwag magmaneho ng sirang motor.</strong> Ipasuri muna ang preno, manibela, gulong at frame.'
      ],
      '#acc-blowout': [
        '<strong>Humawak nang mahigpit pero relax</strong> at tumingin sa gusto mong puntahan. Huwag mag-panic brake.',
        '<strong>Dahan-dahang bitawan ang throttle</strong> at hayaang bumagal ang motor. Huwag biglang isara.',
        '<strong>Flat sa likod:</strong> gumagewang ang likod. Panatilihing tuwid ang motor at <em>bahagyang</em> magpreno gamit ang harap lang kapag matatag na.',
        '<strong>Flat sa harap:</strong> bumibigat ang manibela. Hawakan nang mahigpit at <em>bahagyang</em> rear brake lang.',
        '<strong>Itabi sa gilid,</strong> huminto nang patayo at huwag nang magmaneho nang flat.'
      ],
      '#acc-fade': [
        'Mag-downshift (o gamitin ang downshift button) agad para madagdagan ang engine braking.',
        'Dahan-dahang pump-in ang lever para bumalik ang presyon at gamitin ang <em>parehong</em> preno.',
        'Bumagal gamit ang kalsada: banayad na pataas, escape lane o bakanteng lugar kung kailangan.',
        'Huminto sa ligtas na lugar at hayaang lumamig ang preno ng 15-20 minuto. Huwag buhusan ng tubig ang mainit na disc.',
        'Ipasuri ang fluid at pads bago magpatuloy. <strong>Pag-iwas:</strong> magpreno nang paputol-putol at panatilihing sariwa ang fluid.'
      ],
      '#acc-hydro': [
        '<strong>Huwag magpreno nang malakas at huwag biglang kumabig.</strong>',
        'Hawakan nang magaan ang manibela at panatilihing tuwid ang motor.',
        'Dahan-dahang bitawan ang throttle at hayaang bumagal hanggang kumapit muli ang gulong.',
        'Saka magpreno nang banayad sa tuwid na linya, at magdahan-dahan sa susunod na ilang kilometro.'
      ],
      '#acc-smart': [
        'Huminto sa ligtas na lugar at patayin ang motor.',
        'Gamitin ang <strong>mechanical key</strong> para i-unlock at buksan ang upuan. Tiyaking umiilaw ang ilaw ng storage.',
        'Pindutin nang <strong>isang beses ang ON switch</strong>.',
        'Nang hindi isinasara ang upuan, <strong>itaas at ibaba ito nang tatlong beses sa loob ng 10 segundo</strong>. Iilaw ang smart key indicator nang 3 segundo: nasa Emergency Mode ka na.',
        'Kapag namatay ang indicator, ilagay ang ID number <strong>isang digit bawat beses</strong>: pindutin nang matagal ang switch na nakasaad sa manual mo, kikislap ang indicator, at bitawan pagkatapos ng kasing-dami ng kislap ng digit (1 kislap = 1, 2 kislap = 2).',
        'Kapag tama ang numero, iilaw ang indicator nang <strong>10 segundo</strong>. Pindutin ang ON sa loob ng oras na iyon at i-start ang makina.'
      ],
      '#acc-wontstart': [
        'Tiyaking nasa RUN ang kill switch, nakataas ang side stand at (manual) nasa neutral o nakahawak ang clutch.',
        'Tingnan ang gasolina. Tiyaking nakikilala ang Smart Key o susi.',
        'Subukan ang starter nang maiikli (hanggang 5 segundo). Nauubos ang baterya sa mahabang pag-crank.',
        '<strong>Kung namatay o nalubog sa tubig, HUWAG nang i-restart (panganib ng hydrolock).</strong> Maaaring mabaluktot ang connecting rod kapag may tubig sa silindro. Patayin, itulak sa tuyong lugar, at ipasuri bago subukang mag-start.'
      ]
    }
  };

  function setText(el, fil) {
    if (!el) return;
    if (el.dataset.en === undefined) el.dataset.en = el.textContent;
    el.textContent = lang === 'fil' ? fil : el.dataset.en;
  }
  function translateTclocs() {
    if (lang !== 'fil') return;
    $$('#tclocs-list [data-item]').forEach((cb) => {
      const tr = FIL.items[cb.dataset.item];
      const row = cb.closest('.check-row');
      if (!tr || !row || row.dataset.fil) return;
      const strong = $('strong', row), small = $('small', row), em = $('em', small);
      const tag = em ? em.textContent.replace(/^\(|\)$/g, '') : '';
      strong.textContent = tr[0];
      small.innerHTML = esc(tr[1]) + (tag ? ` <em>(${esc(FIL.tags[tag] || tag)})</em>` : '');
      row.dataset.fil = '1';
    });
    Object.keys(FIL.groups).forEach((g) => {
      const span = $(`#tg-${g} > span:nth-child(2)`);
      if (span) span.textContent = FIL.groups[g];
    });
    const cnt = $('#tclocs-count');
    const m = cnt && cnt.textContent.match(/^(\d+) of (\d+) checked$/);
    if (m) cnt.textContent = `${m[1]} sa ${m[2]} ang na-check`;
  }
  function applyLang() {
    root.setAttribute('lang', lang === 'fil' ? 'fil' : 'en');
    $$('.sidebar a[data-route] span').forEach((s, i) => setText(s, FIL.sidebar[i]));
    $$('.bottom-nav a[data-route] span').forEach((s, i) => setText(s, FIL.bottom[i]));
    setText($('#h-tclocs'), 'T-CLOCS na checklist');
    setText($('#view-tclocs .lead'), 'Dalawang minuto ngayon ay makakaligtas ng biyahe mo. I-tick ang bawat sinuri; naka-save ang progreso sa device na ito.');
    setText($('#tclocs-print span'), 'I-print ang checklist');
    setText($('#tclocs-reset span'), 'I-reset ang checklist');
    setText($('#h-emergency'), 'Tulong sa emergency');
    setText($('#view-emergency .view-head .lead'), 'Manatiling kalmado, pumunta sa ligtas na lugar, saka ayusin ang problema. Gumagana ito kahit offline.');
    setText($('#emergency-print span'), 'I-print ang pahinang ito');
    Object.keys(FIL.accTitles).forEach((k) => setText($(`#accb-${k} > span`), FIL.accTitles[k]));
    Object.keys(FIL.lists).forEach((sel) => {
      const lis = $$(`${sel} ol.steps > li`);
      if (lis.length !== FIL.lists[sel].length) return;
      lis.forEach((li, i) => {
        if (li.dataset.en === undefined) li.dataset.en = li.innerHTML;
        li.innerHTML = lang === 'fil' ? FIL.lists[sel][i] : li.dataset.en;
      });
    });
    if (lang === 'fil') translateTclocs();
    else { $$('#tclocs-list .check-row[data-fil]').forEach((r) => r.removeAttribute('data-fil')); Y.renderTclocs && Y.renderTclocs(); }
    const lb = $('#lang-btn');
    if (lb) { lb.textContent = lang === 'fil' ? 'EN' : 'FIL'; lb.setAttribute('aria-label', lang === 'fil' ? 'Switch to English' : 'Lumipat sa Filipino'); }
  }
  function setLang(l) {
    lang = l === 'fil' ? 'fil' : 'en';
    store.set(K.lang, lang);
    applyLang();
    $$('#set-lang').forEach((s) => { s.value = lang; });
    toast(lang === 'fil' ? 'Wika: Filipino / Taglish' : 'Language: English', { timeout: 1600 });
  }
  Y.setLang = setLang;
  const langBtn = document.createElement('button');
  langBtn.id = 'lang-btn'; langBtn.type = 'button'; langBtn.className = 'btn btn-secondary btn-sm lang-btn';
  langBtn.addEventListener('click', () => setLang(lang === 'fil' ? 'en' : 'fil'));
  $('.appbar-actions').insertBefore(langBtn, $('#search-btn'));
  const tclocsList = $('#tclocs-list');
  new MutationObserver(translateTclocs).observe(tclocsList, { childList: true });
  new MutationObserver(() => { if (lang === 'fil') translateTclocs(); }).observe($('#tclocs-count'), { childList: true, characterData: true, subtree: true });

  /* ---------- Global search ---------- */
  const ROUTE_NAMES = { home: 'Home', techniques: 'Riding Techniques', scenarios: 'Road & Weather', tclocs: 'Pre-Ride T-CLOCS', models: 'Models & Tire PSI', emergency: 'Emergency Help' };
  const ALIASES = {
    flood: ['flood', 'water', 'submerg', 'hydrolock'], flat: ['flat', 'blowout', 'puncture'], psi: ['psi', 'pressure'],
    downshift: ['downshift', 'engine braking'], rain: ['rain', 'wet', 'monsoon'], night: ['night', 'dark', 'visibility'],
    key: ['smart key', 'key'], gps: ['gps', 'location', 'sos'], battery: ['battery', 'charging'],
    error: ['warning', 'indicator', 'fault', 'malfunction'], light: ['light', 'indicator'], pillion: ['pillion', 'passenger'], angkas: ['pillion', 'passenger'],
    tubig: ['flood', 'water'], preno: ['brake', 'braking'], gulong: ['tire', 'tires']
  };
  function buildIndex() {
    const items = [];
    $$('.view').forEach((v) => {
      const view = v.dataset.view, sub = ROUTE_NAMES[view];
      const h1 = $('h1', v);
      items.push({ title: h1.textContent, sub, view, el: h1, text: ($('.lead', v) || { textContent: '' }).textContent });
      $$('.acc-item', v).forEach((a) => { const b = $('.acc-btn', a); items.push({ title: b.textContent.trim(), sub, view, el: a, acc: b, text: $('.acc-panel', a).textContent }); });
      $$('.tabpanel', v).forEach((p) => {
        const tab = document.getElementById(p.getAttribute('aria-labelledby'));
        items.push({ title: `${tab ? tab.textContent : ''}: ${$('h2', p).textContent}`, sub, view, el: p, tab, text: p.textContent });
      });
      $$('.card h3, .tool > h2, .tool > h3, .block > h2, .sos-panel h2', v).forEach((h) => {
        if (h.closest('.acc-item')) return;
        items.push({ title: h.textContent.trim(), sub, view, el: h, text: h.parentElement.textContent });
      });
    });
    Y.MODELS.forEach((m) => items.push({ title: m.name, sub: 'Models & Tire PSI', view: 'models', model: m, text: [m.engine, m.trans, m.features.join(' '), `${m.f} ${m.rs} ${m.rp} psi`, (m.notes || []).join(' ')].join(' ') }));
    items.forEach((i) => { i.l = i.title.toLowerCase(); i.x = i.text.replace(/\s+/g, ' ').toLowerCase(); });
    return items;
  }
  function searchItems(items, q) {
    const toks = q.toLowerCase().split(/\s+/).filter(Boolean);
    if (!toks.length) return [];
    const out = [];
    items.forEach((it) => {
      let score = 0;
      const ok = toks.every((tk) => {
        const alts = [tk].concat(ALIASES[tk] || []);
        if (alts.some((a) => it.l.includes(a))) { score += 3; return true; }
        if (alts.some((a) => it.x.includes(a))) { score += 1; return true; }
        return false;
      });
      if (ok) out.push({ it, score });
    });
    return out.sort((a, b) => b.score - a.score).slice(0, 8).map((o) => o.it);
  }
  function goTo(it) {
    Y.closeModal();
    const target = `#${it.view}`;
    const finish = () => {
      if (it.tab) it.tab.click();
      if (it.acc && it.acc.getAttribute('aria-expanded') === 'false') it.acc.click();
      if (it.model) {
        const s = $('#model-search');
        s.value = it.model.name; s.dispatchEvent(new Event('input', { bubbles: true }));
      }
      const el = it.model ? $('#model-list') : it.el;
      if (el) {
        el.scrollIntoView({ block: 'center', behavior: 'auto' });
        el.classList.add('jump-flash');
        setTimeout(() => el.classList.remove('jump-flash'), 2200);
      }
    };
    if (location.hash.split('?')[0] === target) setTimeout(finish, 60);
    else { location.hash = target; setTimeout(finish, 160); }
  }
  function openSearch() {
    const items = buildIndex();
    sheet('Search the guide', (b) => {
      b.innerHTML = `<div class="field"><label for="gs-input">What do you need? (try “flood”, “flat”, “PSI”, “downshift”)</label>
        <div class="search-box">${icon('i-search')}<input id="gs-input" type="search" autocomplete="off" role="combobox" aria-expanded="false" aria-controls="gs-list" enterkeyhint="go"></div></div>
        <ul id="gs-list" class="gs-list" role="listbox" aria-label="Search results"></ul>
        <p id="gs-empty" class="muted" hidden></p>`;
      const input = $('#gs-input'), list = $('#gs-list'), empty = $('#gs-empty');
      let res = [], active = -1;
      const paint = () => {
        list.innerHTML = res.map((r, i) => `<li role="option" id="gs-${i}" aria-selected="${i === active}" data-i="${i}"><strong>${esc(r.title)}</strong><small>${esc(r.sub)}</small></li>`).join('');
        input.setAttribute('aria-expanded', String(res.length > 0));
        if (active >= 0) input.setAttribute('aria-activedescendant', `gs-${active}`); else input.removeAttribute('aria-activedescendant');
      };
      input.addEventListener('input', () => {
        res = searchItems(items, input.value); active = res.length ? 0 : -1; paint();
        empty.hidden = !(input.value.trim() && !res.length);
        empty.textContent = 'No match. Numbered fault codes differ by model and are read with a dealer tool. Try “warning light”, “flat”, “flood” or “PSI”.';
      });
      input.addEventListener('keydown', (e) => {
        if (e.key === 'ArrowDown' && res.length) { e.preventDefault(); active = (active + 1) % res.length; paint(); }
        else if (e.key === 'ArrowUp' && res.length) { e.preventDefault(); active = (active - 1 + res.length) % res.length; paint(); }
        else if (e.key === 'Enter' && res[active]) { e.preventDefault(); goTo(res[active]); }
      });
      list.addEventListener('click', (e) => { const li = e.target.closest('li[data-i]'); if (li) goTo(res[Number(li.dataset.i)]); });
      setTimeout(() => input.focus(), 30);
    });
  }
  $('#search-btn').addEventListener('click', openSearch);
  document.addEventListener('keydown', (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); if ($('#modal-root').hidden) openSearch(); }
  });
  Y.openSearch = openSearch;

  /* ======================================================================
     Emergency tools
  ====================================================================== */
  const ice = () => store.get(K.ice, {});
  const emergencyNumber = () => tel(ice().emergencyNum) || '911';
  const roadsideNumber = () => tel(ice().roadsideNum) || '136';

  function renderSOS() {
    const m = mount('sos');
    if (!m) return;
    const b = myBike();
    m.innerHTML = `<section class="sos-panel no-print" aria-labelledby="sos-h">
      <h2 id="sos-h">Quick actions</h2>
      ${b ? `<p class="muted small">Your bike: <strong>${esc(b.name)}</strong>${ice().plate ? ` · Plate ${esc(ice().plate)}` : ''}</p>` : ''}
      <div class="sos-call">
        <a class="btn btn-danger" href="tel:${esc(emergencyNumber())}">${icon('i-phone')}<span>Call ${esc(emergencyNumber())}</span></a>
        <a class="btn btn-secondary" href="tel:${esc(roadsideNumber())}">${icon('i-phone')}<span>Roadside ${esc(roadsideNumber())}</span></a>
      </div>
      <div class="sos-grid">
        <button type="button" class="sos-tile sos-primary" data-sos="locate">${icon('i-pin', 28)}<span>Locate &amp; send SOS</span></button>
        <button type="button" class="sos-tile" data-sos="ice">${icon('i-heart', 28)}<span>ICE card</span></button>
        <button type="button" class="sos-tile" data-sos="torch">${icon('i-flash', 28)}<span>Light &amp; strobe</span></button>
        <button type="button" class="sos-tile" data-sos="speak" id="sos-speak">${icon('i-speaker', 28)}<span>Read steps aloud</span></button>
        <button type="button" class="sos-tile" data-sos="incident">${icon('i-camera', 28)}<span>Incident log</span></button>
        <button type="button" class="sos-tile" data-sos="park">${icon('i-pin', 28)}<span>Parked bike</span></button>
      </div>
      <div class="sos-switches">
        ${wakeToggleHTML()}
        ${switchRow('sos-lowpower', 'Low battery mode', 'Dark minimal view, SOS first').replace('id="sos-lowpower"', 'id="sos-lowpower" data-lowpower')}
      </div>
      <p class="muted small">Emergency numbers can be changed in the ICE card. Numbers shown by default: 911 (national emergency) and 136 (MMDA hotline, Metro Manila). Check the right numbers for where you ride.</p>
    </section>`;
    if (!('speechSynthesis' in window)) $('#sos-speak').hidden = true;
    if (!navigator.getBattery) m.querySelector('.sos-panel').classList.add('lp-first');
    syncWakeUI();
    $('#sos-lowpower').checked = root.classList.contains('lowpower');
  }
  document.addEventListener('click', (e) => {
    const tile = e.target.closest('[data-sos]');
    if (!tile) return;
    ({ locate: openLocate, ice: openICE, torch: openTorch, speak: () => openSpeak(), incident: openIncident, park: openParkSheet })[tile.dataset.sos]();
  });

  /* ----- 1. Locate & send SOS ----- */
  function openLocate() {
    sheet('Locate & send SOS', (b) => {
      const p = ice();
      b.innerHTML = `
        <p class="callout callout-danger">${icon('i-alert')}<span>Life-threatening emergency? <a href="tel:${esc(emergencyNumber())}"><strong>Call ${esc(emergencyNumber())}</strong></a> first.</span></p>
        <div id="loc-status" class="loc-status" role="status" aria-live="polite">Finding your location…</div>
        <dl class="kv" id="loc-data" hidden></dl>
        <div class="field"><label for="loc-manual">Where are you? (road, landmark, km marker)</label>
          <input id="loc-manual" type="text" autocomplete="off" placeholder="e.g. Km 42 northbound, near the gas station"></div>
        <div class="field"><label for="loc-msg">SOS message (you can edit it)</label><textarea id="loc-msg" rows="7"></textarea></div>
        <div class="btn-row">
          <a id="loc-sms" class="btn btn-primary" href="sms:">${icon('i-phone')}<span>Text ${p.c1name ? esc(p.c1name) : 'a contact'}</span></a>
          <button id="loc-share" class="btn btn-secondary" type="button" hidden>${icon('i-share')}<span>Share</span></button>
          <button id="loc-copy" class="btn btn-secondary" type="button">${icon('i-copy')}<span>Copy</span></button>
          <button id="loc-retry" class="btn btn-secondary" type="button">${icon('i-refresh')}<span>Retry GPS</span></button>
        </div>`;
      let pos = null, edited = false, stale = false;
      const msgEl = $('#loc-msg'), manual = $('#loc-manual');
      const bike = myBike();
      const build = () => {
        const lines = [`SOS from ${p.name || 'a rider'}${bike ? ` on a Yamaha ${bike.name}` : ''}. I need help.`];
        if (pos) lines.push(`GPS${stale ? ' (last known)' : ''}: ${fmtCoord(pos)} (about ${pos.acc} m)`, mapsLink(pos));
        if (manual.value.trim()) lines.push(`Near: ${manual.value.trim()}`);
        if (p.plate) lines.push(`Plate: ${p.plate}`);
        lines.push(`Sent ${new Date().toLocaleString()}`);
        return lines.join('\n');
      };
      const refresh = () => {
        if (!edited) msgEl.value = build();
        const num = tel(p.c1phone);
        const sep = isIOS ? '&' : '?';
        $('#loc-sms').setAttribute('href', `sms:${num}${sep}body=${encodeURIComponent(msgEl.value)}`);
      };
      msgEl.addEventListener('input', () => { edited = true; refresh(); });
      manual.addEventListener('input', () => { if (edited) { edited = false; } refresh(); });
      const show = () => {
        const d = $('#loc-data');
        if (!pos) { d.hidden = true; return; }
        d.hidden = false;
        d.innerHTML = `<dt>Latitude</dt><dd>${pos.lat.toFixed(6)}</dd><dt>Longitude</dt><dd>${pos.lon.toFixed(6)}</dd><dt>Accuracy</dt><dd>about ${pos.acc} m${stale ? ` · last known (${esc(ago(pos.t))})` : ''}</dd>
          <dt>Map</dt><dd><a href="${esc(mapsLink(pos))}" target="_blank" rel="noopener">Open pin in Maps</a> <small class="muted">(needs data)</small></dd>`;
      };
      const locate = async () => {
        $('#loc-status').textContent = 'Finding your location…';
        stale = false;
        try {
          pos = await getPos();
          $('#loc-status').textContent = 'Location found.';
        } catch (err) {
          const last = store.get(K.lastpos, null);
          if (last) { pos = last; stale = true; }
          $('#loc-status').textContent = err && err.code === 1
            ? 'Location permission was denied. Type where you are below, or allow location for this site in your browser settings.'
            : 'Could not get a GPS fix. Move to open sky and retry, or type where you are below.';
        }
        show(); refresh();
      };
      $('#loc-retry').addEventListener('click', locate);
      $('#loc-copy').addEventListener('click', async () => { hap([30, 60, 30]); toast((await copyText(msgEl.value)) ? 'SOS message copied' : 'Could not copy', { timeout: 1800 }); });
      $('#loc-sms').addEventListener('click', () => hap([30, 60, 30]));
      if (navigator.share) {
        $('#loc-share').hidden = false;
        $('#loc-share').addEventListener('click', () => { hap([30, 60, 30]); navigator.share({ title: 'SOS', text: msgEl.value }).catch(() => {}); });
      }
      refresh();
      locate();
    });
  }

  /* ----- 2. ICE profile + first responder card ----- */
  function openICE() {
    sheet('ICE profile (in case of emergency)', (b) => {
      const p = ice();
      const blood = ['Unknown', 'A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'].map((x) => `<option>${x}</option>`).join('');
      b.innerHTML = `<p class="muted small">Stored only on this device. Anyone who can open this app can see it.</p>
        <form id="ice-form" novalidate>
          <div class="field"><label for="ice-name">Your name</label><input id="ice-name" type="text" autocomplete="name"></div>
          <div class="field"><label for="ice-blood">Blood type</label><select id="ice-blood">${blood}</select></div>
          <div class="field"><label for="ice-allergy">Allergies and medical conditions</label><input id="ice-allergy" type="text"></div>
          <div class="field"><label for="ice-plate">Plate number</label><input id="ice-plate" type="text" autocapitalize="characters"></div>
          <div class="field"><label for="ice-bike">Yamaha model</label><select id="ice-bike"><option value="">Not set</option>${bikeOptions()}</select></div>
          <div class="field"><label for="ice-c1name">Emergency contact 1: name</label><input id="ice-c1name" type="text"></div>
          <div class="field"><label for="ice-c1phone">Contact 1: phone</label><input id="ice-c1phone" type="tel" inputmode="tel" aria-describedby="ice-err"></div>
          <div class="field"><label for="ice-c2name">Emergency contact 2: name</label><input id="ice-c2name" type="text"></div>
          <div class="field"><label for="ice-c2phone">Contact 2: phone</label><input id="ice-c2phone" type="tel" inputmode="tel"></div>
          <div class="field"><label for="ice-emergencyNum">Emergency hotline</label><input id="ice-emergencyNum" type="tel" inputmode="tel" placeholder="911"></div>
          <div class="field"><label for="ice-roadsideNum">Roadside / traffic hotline</label><input id="ice-roadsideNum" type="tel" inputmode="tel" placeholder="136 (MMDA, Metro Manila)"></div>
          <p id="ice-err" class="field-error" role="alert" hidden></p>
          <div class="btn-row"><button class="btn btn-primary" type="submit">Save profile</button>
            <button class="btn btn-secondary" type="button" id="ice-show">${icon('i-heart')}<span>Show to first responder</span></button></div>
        </form>`;
      const fields = ['name', 'blood', 'allergy', 'plate', 'bike', 'c1name', 'c1phone', 'c2name', 'c2phone', 'emergencyNum', 'roadsideNum'];
      fields.forEach((f) => { const el = $(`#ice-${f}`); el.value = p[f] || (f === 'bike' ? store.get(K.bike, '') || '' : ''); });
      const read = () => { const o = {}; fields.forEach((f) => { o[f] = $(`#ice-${f}`).value.trim(); }); return o; };
      const save = () => {
        const o = read(), err = $('#ice-err');
        const bad = ['c1phone', 'c2phone', 'emergencyNum', 'roadsideNum'].filter((f) => o[f] && !validPhone(o[f]));
        ['c1phone', 'c2phone', 'emergencyNum', 'roadsideNum'].forEach((f) => $(`#ice-${f}`).removeAttribute('aria-invalid'));
        if (bad.length) {
          bad.forEach((f) => $(`#ice-${f}`).setAttribute('aria-invalid', 'true'));
          err.textContent = 'Enter phone numbers using digits, spaces, + - ( ) only (6 to 20 characters).';
          err.hidden = false; $(`#ice-${bad[0]}`).focus();
          return null;
        }
        err.hidden = true;
        store.set(K.ice, o);
        if (o.bike && o.bike !== store.get(K.bike, '')) setBike(o.bike);
        renderSOS();
        return o;
      };
      $('#ice-form').addEventListener('submit', (e) => { e.preventDefault(); if (save()) { hap([30, 60, 30]); toast('ICE profile saved', { timeout: 1800 }); } });
      $('#ice-show').addEventListener('click', () => { if (save()) { Y.closeModal(); showResponder(); } });
    });
  }
  function showResponder() {
    const p = ice();
    const m = bikeById(p.bike) || myBike();
    const el = document.createElement('div');
    el.className = 'responder'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('aria-label', 'First responder information');
    const row = (k, v) => (v ? `<div class="resp-row"><span>${esc(k)}</span><strong>${esc(v)}</strong></div>` : '');
    const call = (name, num) => (num ? `<a class="resp-call" href="tel:${esc(tel(num))}">${icon('i-phone', 28)}<span>${esc(name || 'Call')}<br><strong>${esc(num)}</strong></span></a>` : '');
    el.innerHTML = `<button type="button" class="btn btn-primary resp-close">Close</button>
      <h2>Emergency information</h2>
      ${row('Name', p.name)}${row('Blood type', p.blood && p.blood !== 'Unknown' ? p.blood : '')}${row('Allergies / conditions', p.allergy)}${row('Motorcycle', m ? `Yamaha ${m.name}` : '')}${row('Plate', p.plate)}
      ${!p.name && !p.blood && !p.allergy ? '<p>No profile saved yet. Add it from Emergency Help → ICE card.</p>' : ''}
      <div class="resp-calls">${call(p.c1name || 'Contact 1', p.c1phone)}${call(p.c2name || 'Contact 2', p.c2phone)}${call('Emergency', p.emergencyNum || '911')}</div>`;
    document.body.appendChild(el);
    document.body.classList.add('modal-open');
    const prevFocus = document.activeElement;
    const close = () => { el.remove(); document.body.classList.remove('modal-open'); document.removeEventListener('keydown', onKey, true); if (prevFocus && prevFocus.focus) prevFocus.focus(); };
    const onKey = (e) => {
      if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(); }
      if (e.key === 'Tab') {
        const f = $$('a[href], button', el);
        if (!f.length) return;
        if (e.shiftKey && document.activeElement === f[0]) { e.preventDefault(); f[f.length - 1].focus(); }
        else if (!e.shiftKey && document.activeElement === f[f.length - 1]) { e.preventDefault(); f[0].focus(); }
      }
    };
    document.addEventListener('keydown', onKey, true);
    $('.resp-close', el).addEventListener('click', close);
    $('.resp-close', el).focus();
  }

  /* ----- 3. Read steps aloud (speech synthesis) ----- */
  const speech = { items: [], i: 0, playing: false, token: 0, rate: 1 };
  const speechOK = () => 'speechSynthesis' in window && 'SpeechSynthesisUtterance' in window;
  function pickVoice() {
    const vs = window.speechSynthesis.getVoices ? window.speechSynthesis.getVoices() : [];
    const want = lang === 'fil' ? ['fil', 'tl', 'en'] : ['en'];
    for (const w of want) { const v = vs.find((x) => x.lang && x.lang.toLowerCase().startsWith(w)); if (v) return v; }
    return null;
  }
  if (speechOK() && window.speechSynthesis.addEventListener) window.speechSynthesis.addEventListener('voiceschanged', () => {});
  function chunks(text) {
    const parts = text.match(/[^.!?;:]+[.!?;:]?/g) || [text], out = [];
    let cur = '';
    parts.forEach((p) => { if ((cur + p).length > 140 && cur) { out.push(cur.trim()); cur = p; } else cur += p; });
    if (cur.trim()) out.push(cur.trim());
    return out;
  }
  function speakStep(onChange) {
    const tok = ++speech.token;
    window.speechSynthesis.cancel();
    const list = chunks(`Step ${speech.i + 1}. ${speech.items[speech.i]}`);
    const voice = pickVoice();
    list.forEach((txt, n) => {
      const u = new SpeechSynthesisUtterance(txt);
      u.rate = speech.rate; u.lang = voice ? voice.lang : (lang === 'fil' ? 'fil-PH' : 'en-US');
      if (voice) u.voice = voice;
      if (n === list.length - 1) u.onend = () => {
        if (tok !== speech.token || !speech.playing) return;
        if (speech.i < speech.items.length - 1) { speech.i++; onChange(); speakStep(onChange); } else { speech.playing = false; onChange(); }
      };
      u.onerror = (ev) => { if (tok === speech.token && ev.error !== 'canceled' && ev.error !== 'interrupted') { speech.playing = false; onChange(); } };
      window.speechSynthesis.speak(u);
    });
  }
  function openSpeak(preset) {
    if (!speechOK()) { toast('Speech is not supported in this browser.', { timeout: 2500 }); return; }
    const topics = [];
    $$('#view-emergency .acc-item').forEach((a) => {
      const steps = $$('ol.steps > li', a).map((li) => li.textContent.replace(/\s+/g, ' ').trim());
      if (steps.length) topics.push({ title: $('.acc-btn span', a).textContent, steps });
    });
    $$('#view-techniques .tabpanel').forEach((p) => {
      const steps = $$(':scope > ol > li, :scope > ul > li', p).map((li) => li.textContent.replace(/\s+/g, ' ').trim());
      const tab = document.getElementById(p.getAttribute('aria-labelledby'));
      if (steps.length) topics.push({ title: `Technique: ${tab ? tab.textContent : ''}`, steps });
    });
    sheet('Read steps aloud', (b) => {
      b.innerHTML = `<p class="muted small">Pair your phone with a Bluetooth helmet intercom to hear the steps while you stay safely stopped. Never use this while riding.</p>
        <div class="field"><label for="sp-topic">Topic</label><select id="sp-topic">${topics.map((t, i) => `<option value="${i}">${esc(t.title)}</option>`).join('')}</select></div>
        <div class="field"><label for="sp-rate">Speed: <output id="sp-rate-out">1.0×</output></label><input id="sp-rate" type="range" min="0.6" max="1.4" step="0.1" value="1"></div>
        <div id="sp-now" class="sp-now" aria-live="polite"></div>
        <div class="btn-row sp-controls">
          <button id="sp-play" class="btn btn-primary" type="button">${icon('i-play')}<span>Play</span></button>
          <button id="sp-pause" class="btn btn-secondary" type="button">${icon('i-pause')}<span>Pause</span></button>
          <button id="sp-next" class="btn btn-secondary" type="button">${icon('i-skip')}<span>Next step</span></button>
        </div>`;
      const topic = $('#sp-topic');
      const paint = () => { $('#sp-now').innerHTML = `<strong>Step ${speech.i + 1} of ${speech.items.length}</strong><br>${esc(speech.items[speech.i] || '')}`; };
      const load = () => { speech.items = topics[Number(topic.value)].steps; speech.i = 0; speech.playing = false; speech.token++; window.speechSynthesis.cancel(); paint(); };
      if (typeof preset === 'number') topic.value = String(preset);
      load();
      topic.addEventListener('change', load);
      $('#sp-rate').addEventListener('input', (e) => { speech.rate = Number(e.target.value); $('#sp-rate-out').textContent = `${speech.rate.toFixed(1)}×`; });
      $('#sp-play').addEventListener('click', () => {
        if (window.speechSynthesis.paused && speech.playing) { window.speechSynthesis.resume(); return; }
        speech.playing = true; speakStep(paint);
      });
      $('#sp-pause').addEventListener('click', () => { if (window.speechSynthesis.speaking) window.speechSynthesis.pause(); });
      $('#sp-next').addEventListener('click', () => {
        if (speech.i < speech.items.length - 1) speech.i++;
        paint();
        if (speech.playing) speakStep(paint);
      });
    }, () => { speech.playing = false; speech.token++; window.speechSynthesis.cancel(); });
  }
  Y.openSpeak = openSpeak;
  function addReadAloudButtons() {
    if (!speechOK()) return;
    $$('#view-techniques .tabpanel').forEach((p, idx) => {
      if ($('.tts-bar', p)) return;
      const bar = document.createElement('div');
      bar.className = 'tts-bar no-print';
      bar.innerHTML = `<button type="button" class="btn btn-secondary btn-sm">${icon('i-speaker')}<span>Read aloud</span></button>`;
      p.insertBefore(bar, p.children[1] || null);
      $('button', bar).addEventListener('click', () => {
        const title = document.getElementById(p.getAttribute('aria-labelledby')).textContent;
        const all = [];
        $$('#view-emergency .acc-item').forEach((a) => { if ($$('ol.steps > li', a).length) all.push(0); });
        openSpeak(all.length + idx);
        void title;
      });
    });
  }

  /* ----- 4. Torch & strobe ----- */
  let torchStream = null;
  async function torchOn() {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) return 'unsupported';
    try {
      const s = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' } } });
      const track = s.getVideoTracks()[0];
      const caps = track.getCapabilities ? track.getCapabilities() : {};
      if (!caps.torch) { s.getTracks().forEach((t) => t.stop()); return 'unsupported'; }
      await track.applyConstraints({ advanced: [{ torch: true }] });
      torchStream = s;
      return 'ok';
    } catch (e) { return e && e.name === 'NotAllowedError' ? 'denied' : 'unsupported'; }
  }
  function torchOff() { if (torchStream) { torchStream.getTracks().forEach((t) => t.stop()); torchStream = null; } }
  function showStrobe(mode) {
    const el = document.createElement('div');
    el.className = `strobe strobe-${mode}`;
    el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('aria-label', mode === 'strobe' ? 'Hazard strobe' : 'Screen light');
    el.innerHTML = `<button type="button" class="btn btn-primary strobe-close">Stop</button>`;
    document.body.appendChild(el);
    forceWakeOn();
    let timer = null, on = false;
    if (mode === 'strobe') timer = setInterval(() => { on = !on; el.classList.toggle('strobe-alt', on); }, 250);
    const close = () => { clearInterval(timer); el.remove(); forceWakeOff(); document.removeEventListener('keydown', onKey, true); };
    const onKey = (e) => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(); } if (e.key === 'Tab') { e.preventDefault(); $('.strobe-close', el).focus(); } };
    document.addEventListener('keydown', onKey, true);
    $('.strobe-close', el).addEventListener('click', close);
    $('.strobe-close', el).focus();
  }
  function openTorch() {
    sheet('Roadside light & hazard strobe', (b) => {
      b.innerHTML = `<p class="callout callout-warn">${icon('i-alert')}<span><strong>Flashing-light warning.</strong> The strobe flashes about twice a second. Do not use it if flashing lights affect you. Stand clear of traffic first.</span></p>
        <div class="btn-row">
          <button id="tl-led" class="btn btn-primary" type="button" aria-pressed="false">${icon('i-flash')}<span>Phone flashlight: off</span></button>
          <button id="tl-white" class="btn btn-secondary" type="button">${icon('i-sun')}<span>White screen light</span></button>
          <button id="tl-strobe" class="btn btn-secondary" type="button">${icon('i-alert')}<span>Amber hazard strobe</span></button>
        </div>
        <p id="tl-msg" class="muted small" role="status" aria-live="polite">The camera LED works on most Android phones in Chrome. If it is not available, use the screen light or strobe. Raise your screen brightness first. The screen stays awake while a light is on.</p>`;
      const led = $('#tl-led');
      led.setAttribute('aria-pressed', String(!!torchStream));
      $('span', led).textContent = `Phone flashlight: ${torchStream ? 'on' : 'off'}`;
      led.addEventListener('click', async () => {
        if (torchStream) { torchOff(); forceWakeOff(); } else {
          const r = await torchOn();
          if (r === 'ok') forceWakeOn();
          else $('#tl-msg').textContent = r === 'denied' ? 'Camera permission was denied, so the flashlight cannot turn on. Use the screen light instead.' : 'The flashlight is not available on this device or browser (common on iPhone). Use the screen light or strobe instead.';
        }
        led.setAttribute('aria-pressed', String(!!torchStream));
        $('span', led).textContent = `Phone flashlight: ${torchStream ? 'on' : 'off'}`;
      });
      $('#tl-white').addEventListener('click', () => { Y.closeModal(); showStrobe('white'); });
      $('#tl-strobe').addEventListener('click', () => { Y.closeModal(); showStrobe('strobe'); });
    });
  }

  /* ----- 6. Incident logger (IndexedDB photos) ----- */
  const DB = (() => {
    let p;
    const open = () => p || (p = new Promise((res, rej) => {
      if (!('indexedDB' in window)) { rej(new Error('no idb')); return; }
      const r = indexedDB.open('ymg-db', 1);
      r.onupgradeneeded = () => { r.result.createObjectStore('photos', { keyPath: 'id', autoIncrement: true }); };
      r.onsuccess = () => res(r.result);
      r.onerror = () => rej(r.error);
    }));
    const run = async (mode, fn) => {
      const db = await open();
      return new Promise((res, rej) => {
        const tx = db.transaction('photos', mode);
        const req = fn(tx.objectStore('photos'));
        tx.oncomplete = () => res(req ? req.result : undefined);
        tx.onerror = () => rej(tx.error);
      });
    };
    return { add: (rec) => run('readwrite', (s) => s.add(rec)), all: () => run('readonly', (s) => s.getAll()), del: (id) => run('readwrite', (s) => s.delete(id)), clear: () => run('readwrite', (s) => s.clear()) };
  })();
  function shrink(file) {
    return new Promise((res) => {
      const url = URL.createObjectURL(file), img = new Image();
      img.onload = () => {
        const k = Math.min(1, 1600 / Math.max(img.width, img.height));
        const c = document.createElement('canvas');
        c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
        c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
        URL.revokeObjectURL(url);
        c.toBlob((blob) => res(blob || file), 'image/jpeg', 0.78);
      };
      img.onerror = () => { URL.revokeObjectURL(url); res(file); };
      img.src = url;
    });
  }
  const INCIDENT_STEPS = [
    'Move yourself and the bike out of traffic if you can. Hazard lights on.',
    'Check for injuries. Call emergency services if anyone is hurt. Do not move someone with a neck or back injury.',
    'Photograph the scene before anything is moved (damage, plates, road, signs), only if it is safe to do so.',
    'Collect names, plate numbers, licence and insurance details, and witness contacts.',
    'Report to the police or your insurer, and get a medical check even if you feel fine.'
  ];
  function openIncident() {
    const urls = [];
    sheet('Roadside incident log', (b) => {
      let rec = store.get(K.incident, null);
      b.innerHTML = `<p class="muted small">Notes stay on this device. Photos are resized and kept in the browser's local database until you delete them.</p>
        <div id="inc-start-wrap"></div>
        <ol class="steps inc-steps" id="inc-steps"></ol>
        <div class="field"><label for="inc-notes">Notes</label><textarea id="inc-notes" rows="4" placeholder="What happened, other vehicles, witnesses…"></textarea></div>
        <div class="field"><label for="inc-photo">Add photos (max 10)</label><input id="inc-photo" type="file" accept="image/*" capture="environment" multiple></div>
        <div id="inc-photos" class="inc-photos"></div>
        <p id="inc-quota" class="muted small" role="status"></p>
        <p id="inc-err" class="field-error" role="alert" hidden></p>
        <div class="btn-row"><button id="inc-export" class="btn btn-primary" type="button">${icon('i-download')}<span>Export summary</span></button>
          <button id="inc-clear" class="btn btn-secondary" type="button">${icon('i-trash')}<span>Delete log</span></button></div>`;
      const save = () => store.set(K.incident, rec);
      const paintSteps = () => {
        $('#inc-steps').innerHTML = INCIDENT_STEPS.map((s, i) => `<li><label class="inc-step"><input type="checkbox" data-s="${i}" ${rec && rec.steps[i] ? 'checked' : ''}><span>${esc(s)}</span></label></li>`).join('');
      };
      const paintStart = () => {
        $('#inc-start-wrap').innerHTML = rec
          ? `<p class="callout callout-info">${icon('i-info')}<span>Log started ${esc(new Date(rec.start).toLocaleString())}${rec.pos ? `<br>GPS ${esc(fmtCoord(rec.pos))} (about ${rec.pos.acc} m)` : '<br>No GPS fix recorded.'}</span></p>`
          : `<button id="inc-begin" class="btn btn-primary" type="button">${icon('i-pin')}<span>Start log (time + GPS)</span></button>`;
        const bt = $('#inc-begin');
        if (bt) bt.addEventListener('click', async () => {
          bt.disabled = true;
          let pos = null;
          try { pos = await getPos(); } catch (e) { pos = null; }
          rec = { start: Date.now(), pos, steps: INCIDENT_STEPS.map(() => false), notes: '' };
          save(); paintStart();
        });
      };
      const paintPhotos = async () => {
        urls.splice(0).forEach((u) => URL.revokeObjectURL(u));
        let photos = [];
        try { photos = await DB.all(); } catch (e) { $('#inc-photos').textContent = 'Photo storage is not available in this browser.'; return; }
        $('#inc-photos').innerHTML = photos.map((p) => { const u = URL.createObjectURL(p.blob); urls.push(u); return `<figure><img src="${u}" width="120" height="120" alt="Incident photo ${p.id}"><button type="button" class="icon-btn" data-delphoto="${p.id}" aria-label="Delete photo ${p.id}">${icon('i-trash')}</button></figure>`; }).join('') || '<p class="muted small">No photos yet.</p>';
        $('#inc-photo').disabled = photos.length >= 10;
        const q = $('#inc-quota');
        if (q && navigator.storage && navigator.storage.estimate) {
          try {
            const e = await navigator.storage.estimate();
            if (e.quota) {
              const pct = Math.round((e.usage / e.quota) * 100);
              q.textContent = `Device storage used by this site: ${(e.usage / 1048576).toFixed(1)} MB (${pct}% of the browser's allowance).${pct >= 80 ? ' Storage is nearly full: delete old photos.' : ''}`;
            }
          } catch (x) { /* estimate unavailable */ }
        }
      };
      paintStart(); paintSteps(); paintPhotos();
      $('#inc-notes').value = rec ? rec.notes : '';
      $('#inc-steps').addEventListener('change', (e) => {
        const c = e.target.closest('[data-s]');
        if (!c) return;
        if (!rec) { rec = { start: Date.now(), pos: null, steps: INCIDENT_STEPS.map(() => false), notes: '' }; paintStart(); }
        rec.steps[Number(c.dataset.s)] = c.checked; save(); hap(14);
      });
      $('#inc-notes').addEventListener('input', (e) => { if (!rec) { rec = { start: Date.now(), pos: null, steps: INCIDENT_STEPS.map(() => false), notes: '' }; paintStart(); } rec.notes = e.target.value; save(); });
      $('#inc-photo').addEventListener('change', async (e) => {
        const err = $('#inc-err'); err.hidden = true;
        try {
          const have = (await DB.all()).length;
          const files = Array.from(e.target.files).slice(0, 10 - have);
          for (const f of files) { if (!f.type.startsWith('image/')) continue; await DB.add({ blob: await shrink(f), t: Date.now() }); }
          e.target.value = '';
          await paintPhotos();
        } catch (x) { err.textContent = x && x.name === 'QuotaExceededError' ? 'Device storage is full. Delete old photos and try again.' : 'Could not save the photo on this device.'; err.hidden = false; }
      });
      $('#inc-photos').addEventListener('click', async (e) => { const d = e.target.closest('[data-delphoto]'); if (d) { await DB.del(Number(d.dataset.delphoto)); paintPhotos(); } });
      $('#inc-export').addEventListener('click', async () => {
        let n = 0; try { n = (await DB.all()).length; } catch (x) { n = 0; }
        const lines = ['Roadside incident summary', `Guide: November 2026 Yamaha 120-180cc Driving Guide`, `Started: ${rec ? new Date(rec.start).toLocaleString() : 'not started'}`,
          `GPS: ${rec && rec.pos ? `${fmtCoord(rec.pos)} (about ${rec.pos.acc} m) ${mapsLink(rec.pos)}` : 'not recorded'}`, `Bike: ${myBike() ? myBike().name : 'not set'}${ice().plate ? `, plate ${ice().plate}` : ''}`, '', 'Steps:'];
        INCIDENT_STEPS.forEach((s, i) => lines.push(`[${rec && rec.steps[i] ? 'x' : ' '}] ${s}`));
        lines.push('', `Photos stored on device: ${n}`, '', 'Notes:', rec ? rec.notes || '(none)' : '(none)');
        download(`incident-${new Date().toISOString().slice(0, 16).replace(/[:T]/g, '-')}.txt`, lines.join('\n'));
        toast('Summary exported', { timeout: 1800 });
      });
      $('#inc-clear').addEventListener('click', async () => {
        if (!confirm('Delete this incident log and all stored photos?')) return;
        try { await DB.clear(); } catch (x) { /* no photos */ }
        localStorage.removeItem(K.incident); rec = null; $('#inc-notes').value = '';
        paintStart(); paintSteps(); paintPhotos(); toast('Incident log deleted', { timeout: 1800 });
      });
    }, () => { urls.splice(0).forEach((u) => URL.revokeObjectURL(u)); });
  }

  /* ----- 7. Parked bike pin ----- */
  function renderParking(host) {
    const p = store.get(K.parked, null);
    host.setAttribute('data-parking-root', '');
    host.innerHTML = p
      ? `<div class="parking-saved"><strong>${icon('i-pin')} Parked ${esc(ago(p.t))}</strong>
          <p>${esc(fmtCoord(p))} (about ${p.acc} m)${p.note ? `<br>Note: ${esc(p.note)}` : ''}</p>
          <div class="btn-row"><a class="btn btn-primary" target="_blank" rel="noopener" href="https://www.google.com/maps/dir/?api=1&destination=${p.lat.toFixed(6)},${p.lon.toFixed(6)}&travelmode=walking">${icon('i-pin')}<span>Navigate back to bike</span></a>
            <button type="button" class="btn btn-secondary" data-park="save">${icon('i-refresh')}<span>Update spot</span></button>
            <button type="button" class="btn btn-secondary" data-park="clear">${icon('i-trash')}<span>Clear</span></button></div>
          <p class="muted small">Coordinates are saved offline. Maps needs a connection to draw the route.</p></div>`
      : `<div class="field"><label for="park-note-${host.dataset.id || 'x'}">Floor / bay note (optional, helps where GPS drops, such as basements)</label>
          <input type="text" data-park-note id="park-note-${host.dataset.id || 'x'}" placeholder="e.g. B2, near the elevator"></div>
         <button type="button" class="btn btn-primary" data-park="save">${icon('i-pin')}<span>Save my parked bike</span></button>
         <p class="muted small" data-park-msg role="status" aria-live="polite"></p>`;
  }
  function refreshParking() { $$('[data-parking-root]').forEach((h) => renderParking(h)); }
  document.addEventListener('click', async (e) => {
    const b = e.target.closest('[data-park]');
    if (!b) return;
    const host = b.closest('[data-parking-root]');
    if (b.dataset.park === 'clear') { localStorage.removeItem(K.parked); refreshParking(); toast('Parked spot cleared', { timeout: 1500 }); return; }
    const noteEl = $('[data-park-note]', host);
    const old = store.get(K.parked, null);
    const note = noteEl ? noteEl.value.trim() : (old ? old.note : '');
    b.disabled = true;
    try {
      const pos = await getPos();
      store.set(K.parked, { lat: pos.lat, lon: pos.lon, acc: pos.acc, t: pos.t, note });
      hap([30, 60, 30]); toast('Parked bike saved', { timeout: 1800 });
    } catch (err) {
      const msg = $('[data-park-msg]', host);
      if (msg) msg.textContent = err && err.code === 1 ? 'Location permission was denied. Allow location for this site and try again.' : 'Could not get a GPS fix. Move to open sky and try again.';
      b.disabled = false; return;
    }
    refreshParking();
  });
  function openParkSheet() { sheet('Parked bike', (b) => { const h = document.createElement('div'); h.dataset.id = 'sheet'; b.appendChild(h); renderParking(h); }); }
  function renderParkingHome() {
    const m = mount('parking');
    if (!m) return;
    m.innerHTML = `<section class="card parking-card"><h3>Where did I park?</h3><div data-parking-home data-id="home"></div></section>`;
    renderParking($('[data-parking-home]', m));
  }

  /* ---------- wake toggle on T-CLOCS ---------- */
  const tcBar = document.createElement('div');
  tcBar.className = 'tclocs-extra no-print';
  tcBar.innerHTML = wakeToggleHTML();
  $('#tclocs-list').parentNode.insertBefore(tcBar, $('#tclocs-list'));

  /* ---------- init ---------- */
  renderSOS();
  renderParkingHome();
  addReadAloudButtons();
  syncWakeUI();
  applyLang();
  syncWake();
  const releaseHW = () => { torchOff(); if (speechOK()) window.speechSynthesis.cancel(); };
  window.addEventListener('pagehide', releaseHW);
  window.addEventListener('hashchange', () => { if (!location.hash.startsWith('#emergency')) torchOff(); });
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') torchOff(); });
})();

/* Rider features, part 2: YECVT trainer, Y-Connect, decoder, SSS, Smart Key note,
   tire/load calculator, maintenance tracker, flood gauge, My Bike card. */
(() => {
  'use strict';
  const Y = window.YMG;
  if (!Y || !Y.K) return;
  const { $, $$, esc, icon, store, toast, K, mount, accItem, hap, download, myBike } = Y;
  const num = (v) => (v === '' || v == null ? NaN : Number(v));

  /* ---------- My Bike card ---------- */
  function renderMyBike() {
    const m = mount('mybike'); if (!m) return;
    const b = myBike();
    m.innerHTML = `<section class="card mybike-card"><h3>My bike</h3>
      ${b ? `<p><strong>${esc(b.name)}</strong><br><span class="muted">${esc(b.engine)} · ${esc(b.trans)}</span></p>
        <dl class="kv"><dt>Tire PSI (cold)</dt><dd>Front ${b.f} · Rear solo ${b.rs} · Rear pillion ${b.rp}</dd><dt>Fuel</dt><dd>${esc(b.fuel)}</dd></dl>`
      : '<p class="muted">Pick your Yamaha to see its tire pressures and tailored checklist first.</p>'}
      <div class="field"><label for="mybike-sel">Yamaha model</label><select id="mybike-sel"><option value="">Not set</option>${Y.MODELS.map((x) => `<option value="${x.id}">${esc(x.name)}</option>`).join('')}</select></div></section>`;
    $('#mybike-sel').value = store.get(K.bike, '') || '';
    $('#mybike-sel').addEventListener('change', (e) => Y.setBike(e.target.value));
  }

  /* ---------- YECVT trainer ---------- */
  function renderYecvt() {
    const m = mount('yecvt-trainer'); if (!m) return;
    const LEVELS = [
      ['Level 1', 'Light engine braking', 'Gentle slowdowns, flat roads, city traffic.'],
      ['Level 2', 'Medium engine braking', 'Rolling descents and approaching junctions.'],
      ['Level 3', 'Strongest engine braking', 'Long or steep descents, wet roads.']
    ];
    m.innerHTML = `<section class="tool"><h3>Downshift practice (general technique guide)</h3>
      <p class="muted small">Yamaha describes YECVT downshift as three levels. Exact behavior per level is not published, so the descriptions below are a technique guide, not specifications. Check your manual.</p>
      <div class="field"><label for="yt-scn">Situation</label><select id="yt-scn">
        <option value="0">Slowing for a junction</option><option value="1">Rolling descent</option><option value="2">Long steep descent</option><option value="3">Wet road braking</option></select></div>
      <div id="yt-out" class="result" aria-live="polite"></div>
      <div class="table-wrap"><table class="table"><caption class="sr-only">Touring and Sport modes, general guide</caption><thead><tr><th scope="col">Mode</th><th scope="col">Generally suits</th></tr></thead>
      <tbody><tr><th scope="row">Touring</th><td>Smooth city riding, wet roads, relaxed fuel-conscious pace.</td></tr><tr><th scope="row">Sport</th><td>Overtaking, hills and a livelier response on dry roads.</td></tr></tbody></table></div>
      <p class="muted small">Mode names come from Yamaha's published YECVT description. How each feels varies with speed and load, so this is general technique, not a specification.</p>
      <table class="table"><caption class="sr-only">General technique guide</caption><thead><tr><th scope="col">Level</th><th scope="col">Feel</th><th scope="col">Use for</th></tr></thead>
      <tbody>${LEVELS.map((l) => `<tr><th scope="row">${l[0]}</th><td>${l[1]}</td><td>${l[2]}</td></tr>`).join('')}</tbody></table></section>`;
    const ADV = [
      ['Level 1 to 2', 'Roll off the throttle early, then step down as speed falls. Finish braking with both brakes before the junction.'],
      ['Level 2', 'Hold a steady speed and let engine braking do part of the work; add light brake pressure as needed.'],
      ['Level 3', 'Use engine braking to hold speed and tap the brakes briefly rather than dragging them, to avoid brake fade.'],
      ['Level 1 to 2', 'Wet roads: avoid abrupt level changes mid-corner; roll off smoothly and brake in a straight line.']
    ];
    const paint = () => { const a = ADV[Number($('#yt-scn').value)]; $('#yt-out').innerHTML = `<div class="callout callout-info">${icon('i-info')}<span><strong>${a[0]}.</strong> ${esc(a[1])}</span></div>`; };
    $('#yt-scn').addEventListener('change', paint); paint();
  }

  /* ---------- Y-Connect, dashboard decoder, SSS ---------- */
  function renderModelAccordions() {
    const host = mount('yconnect-models'); if (!host) return;
    const yc = accItem('yconnect', 'Y-Connect app guide',
      `<p>Y-Connect is Yamaha's smartphone app for compatible models. Features and availability vary by model and market, so check the Yamaha Y-Connect page for your bike.</p>
       <ol class="steps"><li>Install the Y-Connect app from your phone's store.</li><li>Turn on Bluetooth and location permission when asked.</li>
       <li>Follow the pairing steps in the app with your bike switched on.</li><li>Keep the phone firmware and app updated.</li></ol>
       <p class="muted small">Pairing steps depend on the model. This guide does not replace your owner's manual.</p>`);
    const dec = accItem('decoder', 'Dashboard indicator decoder', `
      <div class="field"><label for="dd-sel">Indicator</label><select id="dd-sel">
      <option value="0">ABS</option><option value="1">Engine / FI (malfunction)</option><option value="2">Oil</option><option value="3">Coolant temperature</option>
      <option value="4">Battery</option><option value="5">Traction control (TCS)</option><option value="6">Smart Key</option></select></div>
      <div id="dd-out" class="result" aria-live="polite"></div>
      <p class="muted small">Numbered fault codes differ by model and are read with a dealer tool. This guide does not list codes.</p>`);
    const sss = accItem('sss', 'Stop & Start System (SSS)', `
      <p>Some Yamaha scooters stop the engine automatically when you idle and restart it when you twist the throttle. Whether your bike has it, and the idle time, depend on the model and settings, so check your manual.</p>
      <ul class="bullets"><li>A dashboard indicator shows when the system is active.</li><li>The engine may not auto-stop when it is cold, the battery is low, or the stand is down.</li><li>The system can usually be switched off. Do it before riding in stop-and-go flooded or hot conditions if your manual allows.</li></ul>`);
    [yc, dec, sss].forEach((a) => host.appendChild(a));
    const D = [
      ['Flashes or stays on: the ABS may not be working. Normal brakes still work, but wheels can lock in an emergency. Ride gently and have it checked.', 'danger'],
      ['Lit while riding: the fuel-injection system detected a fault. Reduce speed, stop safely and have it checked. A brief light at start-up is normal.', 'danger'],
      ['Lit while riding: stop safely and switch off. Check the level when the bike is level and cool. Do not ride low on oil.', 'danger'],
      ['Lit or high on the gauge: stop and let it cool. Never open a hot radiator cap. Check level when cold. Liquid-cooled models only.', 'danger'],
      ['Weak or low voltage: lights may dim. Avoid long idling, switch off accessories and have the battery and charging checked.', 'warn'],
      ['Lit or flashing: wheel slip is detected or the system is off. Reduce throttle and ride smoothly. Behavior depends on the model.', 'warn'],
      ['Flashing: the key is not detected or its battery is low. See the Smart Key steps in Emergency Help.', 'warn']
    ];
    const paint = () => { const d = D[Number($('#dd-sel').value)]; $('#dd-out').innerHTML = `<div class="callout callout-${d[1]}">${icon('i-alert')}<span>${esc(d[0])}</span></div>`; };
    $('#dd-sel').addEventListener('change', paint); paint();
  }

  /* ---------- Smart Key: encrypted note (never store the ID code) ---------- */
  const b64 = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf)));
  const unb64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
  async function deriveKey(pass, salt) {
    const base = await crypto.subtle.importKey('raw', new TextEncoder().encode(pass), 'PBKDF2', false, ['deriveKey']);
    return crypto.subtle.deriveKey({ name: 'PBKDF2', salt, iterations: 200000, hash: 'SHA-256' }, base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
  }
  function renderSmartKey() {
    const m = mount('smartkey'); if (!m) return;
    const ok = !!(window.crypto && crypto.subtle);
    m.innerHTML = `<div class="tool"><h3>Where is my ID card? (private note)</h3>
      <p class="callout callout-warn">${icon('i-alert')}<span><strong>Never type the ID number itself here.</strong> Save only where the ID card is kept, such as "in the glovebox envelope".</span></p>
      ${ok ? `<div class="field"><label for="sk-pass">Passphrase</label><input id="sk-pass" type="password" autocomplete="off"></div>
      <div class="field"><label for="sk-note">Note</label><input id="sk-note" type="text" autocomplete="off"></div>
      <div class="btn-row"><button id="sk-save" class="btn btn-primary" type="button">Encrypt &amp; save</button><button id="sk-open" class="btn btn-secondary" type="button">Unlock</button><button id="sk-del" class="btn btn-secondary" type="button">Clear &amp; reset note</button></div>
      <p id="sk-msg" class="muted small" role="status" aria-live="polite"></p>
      <p class="muted small">Encrypted on this device with your passphrase. If you forget it, the note cannot be recovered.</p>` : '<p class="muted">Encryption needs a secure connection (HTTPS). It works on the published site but not when this file is opened directly from your device.</p>'}</div>`;
    if (!ok) return;
    const msg = (t) => { $('#sk-msg').textContent = t; };
    $('#sk-save').addEventListener('click', async () => {
      const pass = $('#sk-pass').value, note = $('#sk-note').value.trim();
      if (pass.length < 6) return msg('Use a passphrase of at least 6 characters.');
      if (!note) return msg('Enter a note first.');
      if (/^\d{4,8}$/.test(note.replace(/\s/g, ''))) return msg('That looks like a code. Describe where the card is instead.');
      const salt = crypto.getRandomValues(new Uint8Array(16)), iv = crypto.getRandomValues(new Uint8Array(12));
      const ct = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await deriveKey(pass, salt), new TextEncoder().encode(note));
      store.set('ymg-smartnote', { s: b64(salt), i: b64(iv), c: b64(ct) });
      $('#sk-note').value = ''; msg('Saved and encrypted.');
    });
    $('#sk-open').addEventListener('click', async () => {
      const d = store.get('ymg-smartnote', null);
      if (!d) return msg('Nothing saved yet.');
      try {
        const pt = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64(d.i) }, await deriveKey($('#sk-pass').value, unb64(d.s)), unb64(d.c));
        msg(`Note: ${new TextDecoder().decode(pt)}`);
      } catch (e) { msg('Wrong passphrase. Your note was not changed. Try again, or use Clear & reset note if you forgot it.'); }
    });
    $('#sk-del').addEventListener('click', () => { store.del('ymg-smartnote'); msg('Note cleared. You can save a new one.'); });
  }

  /* ---------- Tire / load / rain calculator ---------- */
  function renderTireCalc() {
    const m = mount('tirecalc'); if (!m) return;
    m.innerHTML = `<section class="tool" id="tool-tirecalc"><h2>Tire, load &amp; rain calculator</h2>
      <form id="tc-form" novalidate>
        <div class="field"><label for="tc-model">Model</label><select id="tc-model">${Y.MODELS.map((x) => `<option value="${x.id}">${esc(x.name)}</option>`).join('')}</select></div>
        <div class="field"><label for="tc-load">Load</label><select id="tc-load"><option value="s">Rider only</option><option value="p">Rider + passenger / luggage</option></select></div>
        <div class="field"><label for="tc-unit">Unit</label><select id="tc-unit"><option value="psi">psi</option><option value="kpa">kPa</option><option value="bar">bar</option></select></div>
        <label class="check-inline"><input id="tc-rain" type="checkbox"><span>Riding in the rain</span></label>
        <label class="check-inline"><input id="tc-hot" type="checkbox"><span>Tires are hot (just ridden)</span></label>
      </form>
      <div id="tc-out" class="result" aria-live="polite"></div>
      <p class="muted small">Values come from this guide's model table. The placard on your bike is the authority.</p></section>`;
    const sel = $('#tc-model');
    if (myBike()) sel.value = myBike().id;
    const conv = (psi, u) => (u === 'psi' ? `${psi} psi` : u === 'kpa' ? `${Math.round(psi * 6.89476)} kPa` : `${(psi * 0.0689476).toFixed(2)} bar`);
    const paint = () => {
      const b = Y.bikeById(sel.value), u = $('#tc-unit').value, p = $('#tc-load').value === 'p';
      const rear = p ? b.rp : b.rs;
      $('#tc-out').innerHTML = `<div class="metric-row"><div class="metric"><strong>${conv(b.f, u)}</strong><span>Front (cold)</span></div><div class="metric"><strong>${conv(rear, u)}</strong><span>Rear (cold)</span></div></div>
        ${$('#tc-hot').checked ? `<div class="callout callout-warn">${icon('i-alert')}<span>Hot tires read higher. Let them cool for about 30 minutes and measure again. Don't let air out of hot tires.</span></div>` : ''}
        ${$('#tc-rain').checked ? `<div class="callout callout-info">${icon('i-info')}<span>Do not lower pressure for rain. Keep the cold value, double your following distance, brake earlier and smoother, and avoid painted lines and metal covers.</span></div>` : ''}
        ${p ? `<div class="callout callout-info">${icon('i-info')}<span>Set rear suspension preload for the load if your bike allows it, and keep the load low and centered. Don't exceed the maximum load in your manual.</span></div>` : ''}`;
    };
    $('#tc-form').addEventListener('change', paint);
    document.addEventListener('ymg:bike', () => { if (myBike()) { sel.value = myBike().id; paint(); } });
    paint();
  }

  /* ---------- Maintenance tracker ---------- */
  const TK = 'ymg-tracker';
  const DEFAULT_ITEMS = [
    { id: 'oil', name: 'Engine oil & filter', every: 3000, for: 'all' },
    { id: 'brake', name: 'Brake pads & fluid check', every: 5000, for: 'all' },
    { id: 'tire', name: 'Tire wear check', every: 2000, for: 'all' },
    { id: 'air', name: 'Air filter', every: 6000, for: 'all' },
    { id: 'plug', name: 'Spark plug', every: 8000, for: 'all' },
    { id: 'gear', name: 'Final drive gear oil (CVT)', every: 6000, for: 'cvt' },
    { id: 'belt', name: 'V-belt & rollers check (CVT)', every: 6000, for: 'cvt' },
    { id: 'chain', name: 'Chain clean & lube', every: 500, for: 'manual' },
    { id: 'slack', name: 'Chain slack check', every: 1000, for: 'manual' },
    { id: 'clutch', name: 'Clutch free-play check', every: 3000, for: 'manual' }
  ];
  const showFor = (it) => {
    const b = myBike();
    const grp = !b ? 'all' : b.cls === 'manual' ? 'manual' : 'cvt';
    return !it.for || it.for === 'all' || !b || it.for === grp;
  };
  function renderTracker() {
    const m = mount('tracker'); if (!m) return;
    m.innerHTML = `<section class="tool" id="tool-tracker"><h2>Maintenance tracker</h2>
      <p class="muted small">Intervals are typical starting values. Edit them to match your owner's manual.</p>
      <div class="field"><label for="tk-odo">Odometer now (km)</label><input id="tk-odo" type="number" inputmode="numeric" min="0" max="999999"></div>
      <div id="tk-list" class="tk-list"></div>
      <p id="tk-err" class="field-error" role="alert" hidden></p>
      <div class="btn-row"><button id="tk-export" class="btn btn-secondary" type="button">${icon('i-download')}<span>Back up (JSON)</span></button>
        <button id="tk-restore" class="btn btn-secondary" type="button">${icon('i-upload')}<span>Restore</span></button><input id="tk-import" type="file" accept="application/json,.json" hidden></div></section>`;
    let st = store.get(TK, null) || { odo: '', items: [] };
    DEFAULT_ITEMS.forEach((d) => { if (!st.items.some((i) => i.id === d.id)) st.items.push({ ...d, last: '' }); });
    st.items.forEach((i) => { if (!i.for) { const d = DEFAULT_ITEMS.find((x) => x.id === i.id); i.for = d ? d.for : 'all'; } });
    const save = () => store.set(TK, st);
    const statusText = (it) => {
      const last = num(it.last), every = num(it.every), odo = num(st.odo);
      if (!(Number.isFinite(last) && Number.isFinite(every) && Number.isFinite(odo))) return 'Enter last service km';
      const left = last + every - odo;
      return left < 0 ? `Overdue by ${-left} km` : `Due in ${left} km`;
    };
    const status = () => $$('#tk-list .tk-row').forEach((row) => { $('.tk-status', row).textContent = statusText(st.items[Number($('[data-tkdone]', row).dataset.tkdone)]); });
    const paint = () => {
      $('#tk-odo').value = st.odo;
      $('#tk-list').innerHTML = st.items.map((it, i) => {
        if (!showFor(it)) return '';
        const status = statusText(it);
        return `<div class="tk-row"><strong>${esc(it.name)}</strong><span class="tk-status">${esc(status)}</span>
          <label>Every (km)<input type="number" inputmode="numeric" min="1" data-tk="every" data-i="${i}" value="${esc(it.every)}"></label>
          <label>Last done (km)<input type="number" inputmode="numeric" min="0" data-tk="last" data-i="${i}" value="${esc(it.last)}"></label>
          <button class="btn btn-secondary btn-sm" type="button" data-tkdone="${i}">Done now</button></div>`;
      }).join('');
    };
    paint();
    m.addEventListener('change', (e) => {
      if (e.target.id === 'tk-odo') { st.odo = e.target.value; save(); status(); return; }
      else if (e.target.dataset.tk) st.items[Number(e.target.dataset.i)][e.target.dataset.tk] = e.target.value;
      else return;
      save(); status();
    });
    m.addEventListener('click', (e) => {
      const d = e.target.closest('[data-tkdone]'); if (!d) return;
      const err = $('#tk-err');
      if (!Number.isFinite(num(st.odo))) { err.textContent = 'Enter your odometer reading first.'; err.hidden = false; $('#tk-odo').focus(); return; }
      err.hidden = true; st.items[Number(d.dataset.tkdone)].last = st.odo; save(); paint(); hap(14);
    });
    $('#tk-export').addEventListener('click', () => { download('yamaha-maintenance-backup.json', JSON.stringify({ app: 'ymg', v: 1, data: st }, null, 2), 'application/json'); toast('Backup downloaded', { timeout: 1800 }); });
    $('#tk-restore').addEventListener('click', () => $('#tk-import').click());
    $('#tk-import').addEventListener('change', async (e) => {
      const err = $('#tk-err'); err.hidden = true;
      try {
        const j = JSON.parse(await e.target.files[0].text());
        if (!j || j.app !== 'ymg' || !j.data || !Array.isArray(j.data.items)) throw new Error('bad');
        st = { odo: String(j.data.odo ?? ''), items: j.data.items.slice(0, 30).map((i) => ({ id: String(i.id || ''), for: ['all', 'cvt', 'manual'].includes(i.for) ? i.for : 'all', name: String(i.name || 'Item').slice(0, 60), every: String(i.every ?? ''), last: String(i.last ?? '') })) };
        save(); paint(); toast('Backup restored', { timeout: 1800 });
      } catch (x) { err.textContent = 'That file is not a valid backup from this guide.'; err.hidden = false; }
      e.target.value = '';
    });
  }

  /* ---------- Flood gauge ---------- */
  function renderFloodGauge() {
    const tool = $('#tool-flood'); if (!tool) return;
    const g = document.createElement('div');
    g.className = 'flood-gauge'; g.setAttribute('role', 'img');
    tool.querySelector('form').after(g);
    const LIM = { cvt: [5, 10], manual: [8, 15] };
    const paint = () => {
      const [c, h] = LIM[$('#flood-class').value], max = 30;
      const d = Math.min(max, Math.max(0, num($('#flood-depth').value) || 0)), pc = (v) => (v / max) * 100;
      g.setAttribute('aria-label', `Water depth ${d} cm. Caution up to ${c} cm, high risk up to ${h} cm, above that do not ride.`);
      g.innerHTML = `<div class="fg-bar"><span class="fg-z fg-ok" style="width:${pc(c)}%"></span><span class="fg-z fg-warn" style="width:${pc(h - c)}%"></span><span class="fg-z fg-no" style="width:${100 - pc(h)}%"></span><span class="fg-mark" style="left:${pc(d)}%"></span></div>
        <div class="fg-labels"><span>0</span><span>${c} cm</span><span>${h} cm</span><span>30+ cm</span></div>`;
    };
    tool.addEventListener('input', paint); tool.addEventListener('change', paint); paint();
  }

  document.addEventListener('ymg:bike', () => { renderTracker(); });
  renderMyBike(); renderYecvt(); renderModelAccordions(); renderSmartKey(); renderTireCalc(); renderTracker(); renderFloodGauge();
  document.addEventListener('ymg:bike', renderMyBike);
})();

/* Rider features, part 3: device check, backup, Philippine context, drills, print, Filipino coverage. */
(() => {
  'use strict';
  const Y = window.YMG;
  if (!Y || !Y.K) return;
  const { $, $$, esc, icon, store, toast, K, sheet, accItem, hap, download, myBike } = Y;
  const lang = () => Y.getLang();

  function addAcc(viewSel, id, title, html, opts) {
    const host = $(`${viewSel} .accordion`);
    if (!host || document.getElementById(`accb-${id}`)) return;
    host.appendChild(accItem(id, title, html, opts));
  }

  /* ---------- 8. Device check ---------- */
  function openDeviceCheck() {
    sheet('Device check', (b) => {
      const T = (ok, fb) => (ok ? '<span class="badge ok">Supported</span>' : fb ? '<span class="badge warn">Fallback active</span>' : '<span class="badge no">Unsupported</span>');
      const rows = [
        ['Location (GPS)', !!navigator.geolocation, 'geo', 'Test GPS', 'Needs location permission.'],
        ['Camera flashlight', !!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia), 'torch', 'Test flashlight', 'Android Chrome only. Others use the screen light.', true],
        ['Vibration', !!navigator.vibrate, 'vib', 'Test vibration', 'Not available on iPhone. A visual press ring is used instead.', true],
        ['Keep screen awake', 'wakeLock' in navigator, null, '', ''],
        ['Read aloud', 'speechSynthesis' in window, 'tts', 'Test voice', 'Uses the voices installed on your phone.'],
        ['Share sheet', !!navigator.share, null, '', 'Copy and text options are used instead.', true],
        ['Battery level', !!navigator.getBattery, null, '', 'Not in Safari or Firefox. Low battery mode stays a manual switch.', true],
        ['Photo storage (IndexedDB)', 'indexedDB' in window, null, '', ''],
        ['Encryption (HTTPS)', !!(window.crypto && crypto.subtle), null, '', 'Needs HTTPS.']
      ];
      b.innerHTML = `<p class="muted small">Quick check of what this phone and browser support. Tests run only when you tap them.</p>
        <ul class="dc-list">${rows.map((r, i) => `<li><div><strong>${esc(r[0])}</strong> ${T(r[1], r[5])}${r[4] && !r[1] ? `<small>${esc(r[4])}</small>` : ''}</div>${r[2] && r[1] ? `<button type="button" class="btn btn-secondary btn-sm" data-dc="${r[2]}">${esc(r[3])}</button>` : ''}<span class="muted small" id="dc-r-${r[2] || i}" role="status"></span></li>`).join('')}</ul>`;
      const say = (k, t) => { const el = $(`#dc-r-${k}`); if (el) el.textContent = t; };
      b.addEventListener('click', async (e) => {
        const t = e.target.closest('[data-dc]'); if (!t) return;
        const k = t.dataset.dc;
        if (k === 'geo') { say(k, 'Checking…'); try { const p = await Y.getPos(); say(k, `OK, accuracy about ${p.acc} m`); } catch (x) { say(k, 'No fix or permission denied'); } }
        if (k === 'vib') { navigator.vibrate(200); say(k, 'Sent a 200 ms pulse'); }
        if (k === 'tts') { const u = new SpeechSynthesisUtterance('Voice test.'); window.speechSynthesis.cancel(); window.speechSynthesis.speak(u); say(k, 'Playing'); }
        if (k === 'torch') {
          try {
            const s = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' } } });
            const tr = s.getVideoTracks()[0], caps = tr.getCapabilities ? tr.getCapabilities() : {};
            if (caps.torch) { await tr.applyConstraints({ advanced: [{ torch: true }] }); say(k, 'LED on for 2 s'); setTimeout(() => s.getTracks().forEach((x) => x.stop()), 2000); }
            else { s.getTracks().forEach((x) => x.stop()); say(k, 'No flashlight control on this device'); }
          } catch (x) { say(k, 'Camera blocked or not available'); }
        }
      });
    });
  }
  Y.openDeviceCheck = openDeviceCheck;

  /* ---------- 23. Backup / restore ---------- */
  const SENSITIVE = ['ymg-smartnote'];
  function openBackup() {
    sheet('Backup & restore', (b) => {
      b.innerHTML = `<p class="muted small">Saves your bike, ICE contacts, checklist progress, tracker, parked pin and preferences into one file. Incident photos are not included.</p>
        <label class="check-inline"><input type="checkbox" id="bk-enc"><span>Include my encrypted ID-card note</span></label>
        <div class="btn-row"><button id="bk-exp" class="btn btn-primary" type="button">${icon('i-download')}<span>Export backup</span></button>
        <button id="bk-imp-btn" class="btn btn-secondary" type="button">${icon('i-upload')}<span>Restore backup</span></button><input id="bk-imp" type="file" accept="application/json,.json" hidden></div>
        <p id="bk-msg" class="muted small" role="status" aria-live="polite"></p>
        <p class="muted small">The file is plain text. It contains contact names and phone numbers, so keep it private.</p>`;
      $('#bk-exp').addEventListener('click', () => {
        const data = {};
        for (let i = 0; i < localStorage.length; i++) {
          const k = localStorage.key(i);
          if (k.startsWith('ymg-') && !k.includes('dismissed') && (!SENSITIVE.includes(k) || $('#bk-enc').checked)) data[k] = localStorage.getItem(k);
        }
        download(`yamaha-guide-backup-${new Date().toISOString().slice(0, 10)}.json`, JSON.stringify({ app: 'ymg-all', v: 1, data }, null, 2), 'application/json');
        $('#bk-msg').textContent = `Exported ${Object.keys(data).length} items.`;
      });
      $('#bk-imp-btn').addEventListener('click', () => $('#bk-imp').click());
      $('#bk-imp').addEventListener('change', async (e) => {
        try {
          const j = JSON.parse(await e.target.files[0].text());
          if (!j || j.app !== 'ymg-all' || typeof j.data !== 'object') throw new Error('bad');
          let n = 0;
          Object.entries(j.data).forEach(([k, v]) => { if (/^ymg-[a-z-]+$/.test(k) && typeof v === 'string' && v.length < 500000) { try { JSON.parse(v); localStorage.setItem(k, v); n++; } catch (x) { /* skip */ } } });
          $('#bk-msg').textContent = `Restored ${n} items. Reloading…`;
          setTimeout(() => location.reload(), 900);
        } catch (x) { $('#bk-msg').textContent = 'That file is not a valid backup from this guide.'; }
        e.target.value = '';
      });
    });
  }
  Y.openBackup = openBackup;

  /* ---------- 18. Philippine road rules ---------- */
  addAcc('#view-scenarios', 'phrules', 'Philippine road rules (120–180cc)', `
    <div class="callout callout-info">${icon('i-info')}<span>Rules and fines change. Check LTO, DOTr and the tollway operator for the current version. Amounts below are from published summaries.</span></div>
    <ul class="bullets">
      <li><strong>Tolled expressways:</strong> motorcycles under 400cc are turned away at the toll plaza (the displacement on your OR/CR counts). Use the national road instead.</li>
      <li><strong>Helmet (RA 10054):</strong> rider and back-rider both need a helmet with a PS mark or ICC sticker. Listed fines: no helmet ₱1,500 / ₱3,000 / ₱5,000, then ₱10,000 with licence confiscation. Substandard helmet ₱3,000 first offence, ₱5,000 second.</li>
      <li><strong>Passengers:</strong> one back-rider only. Excess passenger fine: ₱1,000. Children may ride only if their feet rest on the pegs, they can hold the rider's waist and they wear a helmet (RA 10666), and not where speeds above 60 km/h are allowed.</li>
      <li><strong>Phone use (RA 10913):</strong> holding a phone while riding starts at ₱5,000.</li>
      <li><strong>Lane splitting and shoulder riding to pass a queue</strong> can be charged as reckless driving.</li>
      <li><strong>Extra lamps:</strong> up to two supplementary white or selective-yellow lamps, aimed downward.</li>
    </ul>
    <p class="muted small">Sources: expressway.ph motorcycle rules; Primer.com.ph motorcycle laws guide; Manila Bulletin report on the sub-400cc expressway ban.</p>`);

  /* ---------- 19. Hotlines accordion ---------- */
  const HK = 'ymg-hotlines';
  function renderHotlines() {
    const body = document.getElementById('acc-hotlines'); if (!body) return;
    const custom = store.get(HK, []);
    const base = [['National emergency', '911'], ['MMDA hotline (Metro Manila)', '136'], ['Philippine Red Cross', '143']];
    const row = (n, t, i) => `<li class="hl-row"><a class="btn btn-secondary" href="tel:${esc(Y.tel(t))}">${icon('i-phone')}<span>${esc(n)}: <strong>${esc(t)}</strong></span></a>${i != null ? `<button type="button" class="icon-btn" data-hl-del="${i}" aria-label="Remove ${esc(n)}">${icon('i-trash')}</button>` : ''}</li>`;
    body.innerHTML = `<ul class="hl-list">${base.map((r) => row(r[0], r[1])).join('')}${custom.map((r, i) => row(r.n, r.t, i)).join('')}</ul>
      <p class="muted small">Check these numbers still apply where you ride. Add your city rescue number or your Yamaha dealer service desk.</p>
      <div class="field"><label for="hl-name">Name</label><input id="hl-name" type="text"></div>
      <div class="field"><label for="hl-tel">Phone</label><input id="hl-tel" type="tel" inputmode="tel"></div>
      <p id="hl-err" class="field-error" role="alert" hidden></p>
      <button id="hl-add" type="button" class="btn btn-secondary">Add number</button>`;
    $('#hl-add').addEventListener('click', () => {
      const n = $('#hl-name').value.trim(), t = $('#hl-tel').value.trim(), err = $('#hl-err');
      if (!n || !Y.validPhone(t)) { err.textContent = 'Enter a name and a valid phone number.'; err.hidden = false; return; }
      store.set(HK, custom.concat([{ n: n.slice(0, 40), t }]).slice(0, 12)); renderHotlines();
    });
    body.addEventListener('click', (e) => { const d = e.target.closest('[data-hl-del]'); if (d) { custom.splice(Number(d.dataset.hlDel), 1); store.set(HK, custom); renderHotlines(); } }, { once: true });
  }
  addAcc('#view-emergency', 'hotlines', 'Philippine emergency numbers', '');
  renderHotlines();

  /* ---------- 20. Flood decision card + 21. Heat & night ---------- */
  addAcc('#view-scenarios', 'floodcard', 'Flooded street: 4-step decision', `
    <ol class="steps">
      <li><strong>Look before you enter.</strong> Compare the water with your exhaust outlet and CVT air-intake height. If you can't see the road surface, or the water moves, don't go.</li>
      <li><strong>Keep a steady, low pace</strong> with steady throttle. Don't chop the throttle or stop in the water.</li>
      <li><strong>If it stalls, do NOT crank the starter.</strong> Water in the cylinder can bend internal parts (hydrolock). Push to dry ground.</li>
      <li><strong>Afterwards:</strong> dry the brakes by tapping them lightly, and have the oil and gear oil checked. Milky oil means water got in.</li>
    </ol>
    <p class="muted small">Use the depth gauge in "Flood depth safety limits" for the limits. These are conservative rules of thumb.</p>`);
  addAcc('#view-scenarios', 'heat', 'Heat & night long rides', `
    <ul class="bullets">
      <li><strong>Tire pressure:</strong> always check cold. Hot asphalt and riding raise pressure, so never let air out of warm tires.</li>
      <li><strong>Hydration:</strong> stop in the shade during the hottest hours. Drink before you feel thirsty and take a break if you feel dizzy.</li>
      <li><strong>Pillion and headlight:</strong> a loaded rear lifts the beam. Adjust the headlight aim if your manual allows, and keep the lens clean.</li>
      <li><strong>Glare and visibility:</strong> use a clear visor at night, reflective strips, and slow down on unlit highways.</li>
    </ul>`);

  /* ---------- 25. Reflex quiz ---------- */
  const QUIZ = [
    ['Your front wheel locks under braking and you are still upright. What now?', ['Release the front lever at once, then squeeze again more gently', 'Hold the lever harder', 'Stamp the rear pedal only'], 0, 'A locked front wheel can wash out. Release and reapply progressively.'],
    ['The rear slips on wet road paint. Best reaction?', ['Roll off smoothly and keep the bike upright', 'Brake hard', 'Twist the throttle'], 0, 'Smooth inputs keep grip. Sudden braking or throttle makes it worse.'],
    ['Your scooter stalls in flood water. What do you do?', ['Keep cranking the starter', 'Do not restart; push to dry ground', 'Rev it hard'], 1, 'Water in the cylinder can cause hydrolock. Cranking can bend the engine internals.'],
    ['You start hydroplaning. Best action?', ['Brake hard', 'Hold straight, ease off the throttle, no sudden inputs', 'Swerve'], 1, 'Wait for the tires to grip again before gentle braking.'],
    ['The rear tire blows out at speed.', ['Grip firmly, ease off the throttle, brake lightly with the good wheel', 'Slam both brakes', 'Accelerate'], 0, 'Stay smooth and steer to the shoulder.'],
    ['Long downhill and the brakes feel soft.', ['Keep braking hard', 'Use engine braking and brake in short bursts, then stop to cool', 'Switch off the engine'], 1, 'Dragging brakes overheats them. Rest and check fluid.'],
    ['When should tire pressure be measured?', ['Cold', 'Right after a long ride', 'Hot is the same'], 0, 'Riding raises pressure. Measure cold.'],
    ['Can a 155cc bike use the Philippine tolled expressways?', ['Yes, with RFID', 'No, under 400cc is turned away', 'Only at night'], 1, 'Use the national road instead.'],
    ['Your Smart Key battery is flat.', ['Follow your manual\'s Emergency Mode steps using the mechanical key', 'Remove the battery', 'Tow it at once'], 0, 'Steps vary by model, so keep your manual and key ID card safe.'],
    ['Riding in the rain, how should you adjust?', ['Lower tire pressure', 'Double your following distance and brake earlier and smoother', 'Ride closer to the car ahead'], 1, 'Wet roads lengthen stopping distance. Keep the placard pressure.']
  ];
  addAcc('#view-emergency', 'quiz', '60-second reflex drill', '<div id="quiz-host"></div>');
  function runQuiz() {
    const host = $('#quiz-host'); if (!host) return;
    const best = store.get('ymg-quizbest', 0);
    let i = 0, score = 0;
    const start = () => { i = 0; score = 0; ask(); };
    const ask = () => {
      const q = QUIZ[i];
      host.innerHTML = `<p class="muted small">Question ${i + 1} of ${QUIZ.length}${best ? ` · Best score ${best}/${QUIZ.length}` : ''}</p>
        <fieldset class="quiz-q"><legend><strong>${esc(q[0])}</strong></legend>${q[1].map((o, n) => `<button type="button" class="btn btn-secondary quiz-opt" data-n="${n}">${esc(o)}</button>`).join('')}</fieldset><div id="quiz-fb" role="status" aria-live="polite"></div>`;
    };
    host.addEventListener('click', (e) => {
      if (e.target.id === 'quiz-start') return start();
      const o = e.target.closest('.quiz-opt'); if (o && !o.disabled) {
        const q = QUIZ[i], right = Number(o.dataset.n) === q[2];
        if (right) score++;
        $$('.quiz-opt', host).forEach((x) => { x.disabled = true; if (Number(x.dataset.n) === q[2]) x.classList.add('is-right'); });
        $('#quiz-fb').innerHTML = `<p class="callout ${right ? 'callout-ok' : 'callout-warn'}">${icon('i-info')}<span><strong>${right ? 'Correct.' : 'Not quite.'}</strong> ${esc(q[3])}</span></p><button id="quiz-next" type="button" class="btn btn-primary">${i === QUIZ.length - 1 ? 'See score' : 'Next'}</button>`;
        $('#quiz-next').focus(); return;
      }
      if (e.target.id === 'quiz-next') {
        if (++i < QUIZ.length) ask(); else {
          const b = Math.max(best, score); store.set('ymg-quizbest', b);
          host.innerHTML = `<p><strong>Score: ${score} of ${QUIZ.length}.</strong> Best: ${b}.</p><button id="quiz-start" type="button" class="btn btn-primary">Try again</button>`;
        }
      }
    });
    host.innerHTML = `<p>Ten quick scenarios to rehearse your reactions while stopped. Nothing is sent anywhere.</p><button id="quiz-start" type="button" class="btn btn-primary">Start drill</button>`;
  }
  runQuiz();

  /* ---------- 24. Wallet ICE print ---------- */
  Y.printWallet = () => {
    const p = store.get(K.ice, {}), m = Y.bikeById(p.bike) || myBike();
    const el = document.createElement('div');
    el.className = 'ice-wallet';
    const r = (k, v) => (v ? `<p><span>${esc(k)}</span> ${esc(v)}</p>` : '');
    el.innerHTML = `<h2>EMERGENCY / ICE</h2>${r('Name', p.name)}${r('Blood', p.blood && p.blood !== 'Unknown' ? p.blood : '')}${r('Allergies', p.allergy)}${r('Bike', m ? `Yamaha ${m.name}` : '')}${r('Plate', p.plate)}${r(p.c1name || 'Contact 1', p.c1phone)}${r(p.c2name || 'Contact 2', p.c2phone)}<small>Cut along the border. Fold to wallet size.</small>`;
    document.body.appendChild(el); document.body.classList.add('print-ice');
    const done = () => { el.remove(); document.body.classList.remove('print-ice'); window.removeEventListener('afterprint', done); };
    window.addEventListener('afterprint', done); window.print(); setTimeout(done, 1500);
  };
  document.addEventListener('click', (e) => { if (e.target.closest('#ice-print')) Y.printWallet(); });
  document.addEventListener('click', (e) => {
    if (!e.target.closest('[data-sos="ice"]')) return;
    setTimeout(() => {
      const row = $('#ice-form .btn-row'); if (row && !$('#ice-print')) {
        const b = document.createElement('button'); b.type = 'button'; b.id = 'ice-print'; b.className = 'btn btn-secondary';
        b.innerHTML = `${icon('i-copy')}<span>Print wallet card</span>`; row.appendChild(b);
      }
    }, 40);
  });

  /* ---------- 22. Filipino coverage for new UI text ---------- */
  const FILD = {
    'Quick actions': 'Mabilisang aksyon', 'Locate & send SOS': 'Hanapin at ipadala ang SOS', 'ICE card': 'ICE card', 'Light & strobe': 'Ilaw at strobe',
    'Read steps aloud': 'Basahin ang mga hakbang', 'Incident log': 'Tala ng aksidente', 'Parked bike': 'Nakaparadang motor', 'Keep screen awake': 'Panatilihing gising ang screen',
    'Low battery mode': 'Low battery mode', 'Settings': 'Mga setting', 'My bike': 'Aking motor', 'Where did I park?': 'Saan ako nag-park?', 'Save my parked bike': 'I-save ang parking',
    'Navigate back to bike': 'Balikan ang motor', 'Update spot': 'I-update', 'Clear': 'Burahin', 'Save profile': 'I-save ang profile', 'Show to first responder': 'Ipakita sa rescuer',
    'Print wallet card': 'I-print ang wallet card', 'Search the guide': 'Hanapin sa gabay', 'Device check': 'Tsek ng device', 'Backup & restore': 'Backup at restore',
    'Export backup': 'I-export ang backup', 'Restore backup': 'I-restore ang backup', 'Start log (time + GPS)': 'Simulan ang tala (oras + GPS)', 'Export summary': 'I-export ang buod',
    'Delete log': 'Burahin ang tala', 'Retry GPS': 'Ulitin ang GPS', 'Copy': 'Kopyahin', 'Share': 'Ibahagi', 'Stop': 'Ihinto', 'Close': 'Isara', 'Play': 'I-play', 'Pause': 'I-pause', 'Next step': 'Susunod',
    'Your name': 'Pangalan mo', 'Blood type': 'Uri ng dugo', 'Plate number': 'Plaka', 'Yamaha model': 'Modelo ng Yamaha', 'Language': 'Wika', 'Display mode': 'Display mode', 'Glove mode': 'Glove mode',
    'Notes': 'Mga tala', 'Name': 'Pangalan', 'Phone': 'Telepono', 'Add number': 'Magdagdag ng numero', 'Maintenance tracker': 'Tracker ng maintenance', 'Odometer now (km)': 'Odometer ngayon (km)',
    'Done now': 'Tapos na ngayon', 'Back up (JSON)': 'I-backup (JSON)', 'Restore': 'I-restore', 'Tire, load & rain calculator': 'Calculator ng gulong, karga at ulan', 'Model': 'Modelo', 'Load': 'Karga',
    'Front (cold)': 'Harap (malamig)', 'Rear (cold)': 'Likod (malamig)', 'Riding in the rain': 'Umuulan ang biyahe', 'Philippine emergency numbers': 'Mga emergency number sa Pilipinas',
    'Philippine road rules (120–180cc)': 'Batas-trapiko sa Pilipinas (120–180cc)', 'Flooded street: 4-step decision': 'Bahang kalsada: 4 na hakbang', 'Heat & night long rides': 'Init at gabi: malayong biyahe',
    '60-second reflex drill': '60-segundong drill ng reaksyon', 'Start drill': 'Simulan ang drill', 'Next': 'Susunod', 'Try again': 'Ulitin', 'See score': 'Tingnan ang score',
    'Quick actions ': 'Mabilisang aksyon', 'Downshift practice (general technique guide)': 'Praktis sa downshift (pangkalahatang gabay)', 'Y-Connect app guide': 'Gabay sa Y-Connect app',
    'Dashboard indicator decoder': 'Decoder ng dashboard indicator', 'Stop & Start System (SSS)': 'Stop & Start System (SSS)', 'Where is my ID card? (private note)': 'Nasaan ang ID card ko? (pribadong tala)',
    'Encrypt & save': 'I-encrypt at i-save', 'Unlock': 'Buksan', 'Clear & reset note': 'Burahin at i-reset ang tala', 'Passphrase': 'Passphrase', 'Note': 'Tala', 'Rider only': 'Rider lang',
    'Rider + passenger / luggage': 'Rider + angkas / karga', 'Unit': 'Yunit', 'Situation': 'Sitwasyon', 'Indicator': 'Indicator', 'Tires are hot (just ridden)': 'Mainit ang gulong (kakagamit lang)',
    'Roadside incident log': 'Tala ng aksidente sa daan', 'ICE profile (in case of emergency)': 'ICE profile (sakaling emergency)', 'Parked bike ': 'Nakaparadang motor', 'Emergency information': 'Impormasyon sa emergency',
    'Roadside light & hazard strobe': 'Ilaw sa daan at hazard strobe', 'Phone flashlight: off': 'Flashlight ng telepono: patay', 'Phone flashlight: on': 'Flashlight ng telepono: bukas',
    'White screen light': 'Puting ilaw ng screen', 'Amber hazard strobe': 'Amber na hazard strobe', 'Locate & send SOS ': 'Hanapin at ipadala ang SOS', 'Save': 'I-save', 'Maintenance': 'Maintenance'
  };
  const SKIP = 'script,style,textarea,input,select,option,svg,[data-no-tr]';
  function trNode(node) {
    const raw = node.nodeValue, t = raw.trim();
    if (!t) return;
    if (node.__en === undefined && !FILD[t]) return;
    if (node.__en === undefined) node.__en = raw;
    const en = node.__en.trim();
    node.nodeValue = lang() === 'fil' && FILD[en] ? node.__en.replace(en, FILD[en]) : node.__en;
  }
  let busy = false;
  function sweep(rootEl) {
    if (busy) return; busy = true;
    const w = document.createTreeWalker(rootEl || document.body, NodeFilter.SHOW_TEXT, { acceptNode: (n) => (n.parentElement && n.parentElement.closest(SKIP) ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT) });
    const nodes = []; while (w.nextNode()) nodes.push(w.currentNode);
    nodes.forEach(trNode);
    $$('[aria-label]').forEach((el) => { if (el.dataset.enAria === undefined && FILD[el.getAttribute('aria-label')]) el.dataset.enAria = el.getAttribute('aria-label'); if (el.dataset.enAria) el.setAttribute('aria-label', lang() === 'fil' ? FILD[el.dataset.enAria] : el.dataset.enAria); });
    busy = false;
  }
  new MutationObserver(() => { if (lang() === 'fil') sweep(); }).observe(document.body, { childList: true, subtree: true });
  const origSet = Y.setLang;
  Y.setLang = (l) => { origSet(l); sweep(); };
  const lb = $('#lang-btn'); if (lb) { const nb = lb.cloneNode(true); lb.replaceWith(nb); nb.addEventListener('click', () => Y.setLang(lang() === 'fil' ? 'en' : 'fil')); }
  document.addEventListener('change', (e) => { if (e.target.id === 'set-lang') sweep(); });
  if (lang() === 'fil') sweep();
})();
