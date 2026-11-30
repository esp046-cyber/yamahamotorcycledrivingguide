/* November 2026 Yamaha 120-180cc Driving Guide — application logic (vanilla ES6+) */
(() => {
  'use strict';

  /* ------------------------------------------------------------------
     Helpers
  ------------------------------------------------------------------ */
  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const reduceMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const icon = (id, size = 20) => `<svg class="ic" width="${size}" height="${size}" aria-hidden="true" focusable="false"><use href="#${id}"/></svg>`;

  const store = {
    get(key, fallback) {
      try { const v = localStorage.getItem(key); return v === null ? fallback : JSON.parse(v); } catch (e) { return fallback; }
    },
    set(key, value) {
      try { localStorage.setItem(key, JSON.stringify(value)); return true; } catch (e) { return false; }
    },
    del(key) { try { localStorage.removeItem(key); } catch (e) { /* storage unavailable */ } }
  };

  const KEYS = { theme: 'ymg-theme', cls: 'ymg-class', onboard: 'ymg-onboard-dismissed', tclocs: 'ymg-tclocs', installDismissed: 'ymg-install-dismissed', iosDismissed: 'ymg-ios-dismissed' };

  const CLASS_LABEL = { cvt125: '125cc CVT', cvt155: '155cc CVT / YECVT', manual: '125-155cc Manual' };

  /* ------------------------------------------------------------------
     Toasts
  ------------------------------------------------------------------ */
  const toastRoot = $('#toasts');
  function toast(message, opts = {}) {
    const el = document.createElement('div');
    el.className = 'toast';
    const text = document.createElement('span');
    text.textContent = message;
    el.appendChild(text);
    if (opts.action) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'btn';
      b.textContent = opts.action.label;
      b.addEventListener('click', () => { opts.action.run(); dismiss(); });
      el.appendChild(b);
    }
    const dismiss = () => {
      if (!el.isConnected) return;
      el.classList.add('is-leaving');
      setTimeout(() => el.remove(), reduceMotion() ? 0 : 180);
    };
    toastRoot.appendChild(el);
    if (opts.timeout !== 0) setTimeout(dismiss, opts.timeout || 4000);
    return dismiss;
  }

  /* ------------------------------------------------------------------
     Accessible modal with focus trap
  ------------------------------------------------------------------ */
  const modalRoot = $('#modal-root');
  const modalEl = $('#modal');
  const modalTitle = $('#modal-title');
  const modalBody = $('#modal-body');
  const modalActions = $('#modal-actions');
  let modalOpener = null;
  let modalOnClose = null;

  const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

  function openModal({ title, html, actions = [], onClose }) {
    modalOpener = document.activeElement;
    modalOnClose = onClose || null;
    modalTitle.textContent = title;
    modalBody.innerHTML = html;
    modalActions.innerHTML = '';
    actions.forEach((a) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = `btn ${a.primary ? 'btn-primary' : 'btn-secondary'}`;
      b.textContent = a.label;
      b.addEventListener('click', () => { closeModal(); if (a.run) a.run(); });
      modalActions.appendChild(b);
    });
    modalRoot.hidden = false;
    document.body.classList.add('modal-open');
    const first = $('.modal-actions .btn-primary', modalEl) || $(FOCUSABLE, modalEl);
    (first || modalEl).focus();
  }

  function closeModal() {
    if (modalRoot.hidden) return;
    modalRoot.hidden = true;
    document.body.classList.remove('modal-open');
    const cb = modalOnClose; modalOnClose = null;
    if (modalOpener && modalOpener.isConnected && typeof modalOpener.focus === 'function') modalOpener.focus();
    modalOpener = null;
    if (cb) cb();
  }

  modalRoot.addEventListener('click', (e) => { if (e.target.closest('[data-close]')) closeModal(); });
  document.addEventListener('keydown', (e) => {
    if (modalRoot.hidden) return;
    if (e.key === 'Escape') { e.preventDefault(); closeModal(); return; }
    if (e.key === 'Tab') {
      const items = $$(FOCUSABLE, modalEl).filter((n) => n.offsetParent !== null || n === document.activeElement);
      if (!items.length) { e.preventDefault(); modalEl.focus(); return; }
      const first = items[0], last = items[items.length - 1];
      if (e.shiftKey && (document.activeElement === first || document.activeElement === modalEl)) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    }
  });

  /* ------------------------------------------------------------------
     Theme (system / light / dark)
  ------------------------------------------------------------------ */
  const themeBtn = $('#theme-btn');
  const themeIcon = $('#theme-icon');
  const themeMetas = $$('meta[name="theme-color"]');
  const metaDefaults = themeMetas.map((m) => ({ el: m, content: m.getAttribute('content'), media: m.getAttribute('media') }));
  const THEME_COLORS = { light: '#1747b8', dark: '#0b111b', sunlight: '#ffffff' };
  const THEME_META = {
    system: { icon: 'i-system', label: 'system' },
    light: { icon: 'i-sun', label: 'light' },
    dark: { icon: 'i-moon', label: 'dark' },
    sunlight: { icon: 'i-contrast', label: 'sunlight high-contrast' }
  };
  let theme = store.get(KEYS.theme, 'system');
  if (!THEME_META[theme]) theme = 'system';

  function applyTheme(announce) {
    const root = document.documentElement;
    if (theme === 'system') root.removeAttribute('data-theme'); else root.setAttribute('data-theme', theme);
    metaDefaults.forEach(({ el, content, media }) => {
      if (theme === 'system') { el.setAttribute('content', content); if (media) el.setAttribute('media', media); }
      else { el.setAttribute('content', THEME_COLORS[theme]); el.removeAttribute('media'); }
    });
    // With an explicit theme both tags lose their media query; keep only one effective value.
    if (theme !== 'system' && themeMetas.length > 1) themeMetas.slice(1).forEach((m) => m.setAttribute('media', 'not all'));
    const info = THEME_META[theme];
    themeIcon.setAttribute('href', `#${info.icon}`);
    themeBtn.setAttribute('aria-label', `Theme: ${info.label}. Activate to change theme.`);
    themeBtn.title = `Theme: ${info.label}`;
    if (announce) toast(`Theme: ${info.label}`, { timeout: 1600 });
  }
  themeBtn.addEventListener('click', () => {
    const order = ['system', 'light', 'dark', 'sunlight'];
    theme = order[(order.indexOf(theme) + 1) % order.length];
    store.set(KEYS.theme, theme);
    applyTheme(true);
  });
  applyTheme(false);

  /* ------------------------------------------------------------------
     Bike class (shared by Home tips + T-CLOCS)
  ------------------------------------------------------------------ */
  const CLASS_TIPS = {
    cvt125: 'Your 125cc CVT scooter is light and nimble. Roll on the throttle gently from a stop, avoid sudden mid-corner throttle changes, and remember engine braking is weak, so brake early. Blue Core Hybrid models (Gear S, Gravis, Fazzio) may restart silently after a stop: keep your feet down and hands ready.',
    cvt155: 'Your 155cc VVA scooter has real pace. Use T-Mode in rain and traffic, S-Mode for hills and overtaking, and Y-Shift (Tech MAX / Aerox SP) to add engine braking before long descents. Check coolant level, and keep TCS on in the wet.',
    manual: 'On a manual 125-155cc, smooth clutch work is everything. Brake first, downshift one gear at a time, and keep revs below the VVA transition (about 6,000-7,400 rpm) in wet or tight corners. Lube and check the chain slack on a regular schedule.'
  };
  let bikeClass = store.get(KEYS.cls, null);
  if (!CLASS_TIPS[bikeClass]) bikeClass = null;

  function renderClassTip() {
    const tip = $('#class-tip');
    if (!bikeClass) {
      tip.innerHTML = `${icon('i-info')}<span>Select a class to see tips for your bike. Not sure? Pick the closest match; you can change it any time.</span>`;
    } else {
      tip.innerHTML = `${icon('i-info')}<span><strong>${esc(CLASS_LABEL[bikeClass])}:</strong> ${esc(CLASS_TIPS[bikeClass])} <a href="#models?class=${bikeClass}">See these models →</a></span>`;
    }
    $$('input[name="bikeclass"]').forEach((r) => { r.checked = r.value === bikeClass; });
  }
  $$('input[name="bikeclass"]').forEach((r) => r.addEventListener('change', () => {
    bikeClass = r.value;
    store.set(KEYS.cls, bikeClass);
    renderClassTip();
    renderTclocs();
  }));

  /* ------------------------------------------------------------------
     T-CLOCS checklist data
  ------------------------------------------------------------------ */
  const TCLOCS = [
    { id: 't', letter: 'T', title: 'Tires & Wheels', items: [
      { id: 't1', text: 'Tire pressure (cold) matches the placard', hint: 'Check solo vs pillion values in Models & Tire PSI. Use a reliable gauge.' },
      { id: 't2', text: 'Tread depth and tire age', hint: 'Wear indicators not reached; no cracks. Replace rubber older than about 5 years.' },
      { id: 't3', text: 'No nails, cuts, bulges or sidewall damage', hint: 'Spin the wheel and look all the way around.' },
      { id: 't4', text: 'Wheels and rims straight, valve caps on', hint: 'No dents, no wobble when spun.' },
      { id: 't5', text: 'Spokes tight, no loose or broken spokes', hint: 'Tap each spoke: a dull note means loose.', only: ['manual'] , tag: 'Spoked wheels (e.g. WR155R)' }
    ] },
    { id: 'c', letter: 'C', title: 'Controls', items: [
      { id: 'c1', text: 'Throttle moves smoothly and snaps back', hint: 'Free play about 3-5 mm at the grip; no sticking at any steering angle.' },
      { id: 'c2', text: 'Front and rear brake levers feel firm', hint: 'No sponginess; travel is consistent; pads are not worn to the limit.' },
      { id: 'c3', text: 'Clutch lever free play and smooth action', hint: 'Cable not frayed; lever returns fully.', only: ['manual'], tag: 'Manual only' },
      { id: 'c4', text: 'Gear shift lever works and returns', hint: 'Check 1-N-2-3 click through with engine off and the bike on its stand.', only: ['manual'], tag: 'Manual only' },
      { id: 'c5', text: 'Steering turns lock to lock without tight spots', hint: 'No cables or wires pulled or pinched.' },
      { id: 'c6', text: 'Engine kill switch and starter work', hint: 'Mirrors tight and clear.' }
    ] },
    { id: 'l', letter: 'L', title: 'Lights & Electrics', items: [
      { id: 'l1', text: 'Headlight low and high beam work', hint: 'Lens clean and aimed correctly.' },
      { id: 'l2', text: 'Tail light and brake light on both levers', hint: 'Check with each lever separately.' },
      { id: 'l3', text: 'Turn signals and hazards flash correctly', hint: 'Both sides; no hyper-flash.' },
      { id: 'l4', text: 'Horn works and dashboard shows no warnings', hint: 'Self-check completes; no ABS, FI or TCS fault lights.' },
      { id: 'l5', text: 'Smart Key / Y-Connect fob battery healthy (if fitted)', hint: 'Fob recognized at the switch; replace weak cells early.' }
    ] },
    { id: 'o', letter: 'O', title: 'Oil, Coolant & Fluids', items: [
      { id: 'o1', text: 'Engine oil level correct', hint: 'Bike upright on level ground; read the sight window or dipstick per manual.' },
      { id: 'o2', text: 'Coolant level between MIN and MAX (cold)', hint: 'Liquid-cooled models only. Never open the cap when hot.', only: ['cvt155', 'manual'], tag: 'Liquid-cooled models' },
      { id: 'o3', text: 'Brake fluid level and no leaks', hint: 'Reservoirs above MIN; hoses and calipers dry.' },
      { id: 'o4', text: 'Fuel level and cap sealed, no leaks', hint: 'Use the grade in the Models reference.' },
      { id: 'o5', text: 'No oil or gear-oil leaks under the bike', hint: 'Check the ground and the final-drive housing.', only: ['cvt125', 'cvt155'], tag: 'CVT scooters' }
    ] },
    { id: 'ch', letter: 'C', title: 'Chassis, Chain & CVT Belt', items: [
      { id: 'ch1', text: 'Chain slack within spec, clean and lubed', hint: 'Check at the tightest point; no rusty or stiff links.', only: ['manual'], tag: 'Manual only' },
      { id: 'ch2', text: 'Sprockets not hooked or worn', hint: 'Teeth are symmetrical; chain guard secure.', only: ['manual'], tag: 'Manual only' },
      { id: 'ch3', text: 'CVT pulls away smoothly, no shudder or slip', hint: 'Belt wear is checked by a shop at the service interval. Report vibration or whining.', only: ['cvt125', 'cvt155'], tag: 'CVT scooters' },
      { id: 'ch4', text: 'CVT air duct and case are clear and dry', hint: 'No water, mud or debris, especially after flood or heavy rain.', only: ['cvt125', 'cvt155'], tag: 'CVT scooters' },
      { id: 'ch5', text: 'Suspension bounces once, forks and shock not leaking', hint: 'Rear preload set for your load (solo vs pillion).' },
      { id: 'ch6', text: 'Axle nuts, fasteners and bodywork secure', hint: 'Nothing rattling or hanging loose.' }
    ] },
    { id: 's', letter: 'S', title: 'Stands', items: [
      { id: 's1', text: 'Side stand retracts fully on its spring', hint: 'Does not drop under vibration.' },
      { id: 's2', text: 'Side-stand cut-off switch works', hint: 'Engine will not run in gear with the stand down (per manual).' },
      { id: 's3', text: 'Centre stand latches and returns (if fitted)', hint: 'Spring firm; no bent legs.' }
    ] },
    { id: 'r', letter: '+', title: 'Rider readiness', items: [
      { id: 'r1', text: 'Helmet certified, strap fastened, visor clean', hint: 'Fit snug; no loose padding.' },
      { id: 'r2', text: 'Gloves, jacket with armor, long pants, closed shoes', hint: 'Add rain gear and reflective strips for wet or night rides.' },
      { id: 'r3', text: 'Licence and registration papers on you', hint: 'Phone charged; emergency number saved.' }
    ] }
  ];

  function visibleItems(group) {
    return group.items.filter((it) => !it.only || !bikeClass || it.only.includes(bikeClass));
  }

  let tclocsState = store.get(KEYS.tclocs, { checks: {}, date: null });
  if (!tclocsState || typeof tclocsState !== 'object' || !tclocsState.checks) tclocsState = { checks: {}, date: null };

  const today = () => new Date().toISOString().slice(0, 10);

  function renderTclocs() {
    const list = $('#tclocs-list');
    if (!list) return;
    list.innerHTML = TCLOCS.map((g) => {
      const items = visibleItems(g);
      if (!items.length) return '';
      return `<section class="tclocs-group" aria-labelledby="tg-${g.id}">
        <h2 id="tg-${g.id}"><span class="tclocs-letter" aria-hidden="true">${esc(g.letter)}</span><span>${esc(g.title)}</span><span class="group-count" data-group-count="${g.id}"></span></h2>
        <ul>${items.map((it) => `<li><label class="check-row" for="cb-${it.id}">
          <input type="checkbox" id="cb-${it.id}" data-item="${it.id}" ${tclocsState.checks[it.id] ? 'checked' : ''}>
          <span class="check-text"><strong>${esc(it.text)}</strong><small>${esc(it.hint)}${it.tag ? ` <em>(${esc(it.tag)})</em>` : ''}</small></span>
        </label></li>`).join('')}</ul>
      </section>`;
    }).join('');
    $('#tclocs-class-label').innerHTML = bikeClass
      ? `Showing items for <strong>${esc(CLASS_LABEL[bikeClass])}</strong> · <a href="#home">change</a>`
      : `Showing all items · <a href="#home">choose your bike class</a>`;
    updateTclocsProgress(false);
  }

  function updateTclocsProgress(announceDone) {
    const all = TCLOCS.flatMap((g) => visibleItems(g));
    const done = all.filter((it) => tclocsState.checks[it.id]).length;
    const pct = all.length ? Math.round((done / all.length) * 100) : 0;
    $('#tclocs-count').textContent = `${done} of ${all.length} checked`;
    const bar = $('#tclocs-bar');
    bar.setAttribute('aria-valuenow', String(pct));
    bar.setAttribute('aria-valuetext', `${pct}% complete`);
    bar.classList.toggle('is-done', pct === 100);
    $('#tclocs-fill').style.inlineSize = `${pct}%`;
    TCLOCS.forEach((g) => {
      const el = $(`[data-group-count="${g.id}"]`);
      if (!el) return;
      const its = visibleItems(g);
      el.textContent = `${its.filter((i) => tclocsState.checks[i.id]).length}/${its.length}`;
    });
    const complete = all.length > 0 && done === all.length;
    $('#tclocs-done').hidden = !complete;
    const stale = done > 0 && tclocsState.date && tclocsState.date !== today();
    $('#tclocs-stale').hidden = !stale;
    if (complete && announceDone) toast('Checklist complete. Ride safe!', { timeout: 3500 });
  }

  $('#tclocs-list').addEventListener('change', (e) => {
    const cb = e.target.closest('input[data-item]');
    if (!cb) return;
    if (cb.checked) tclocsState.checks[cb.dataset.item] = true; else delete tclocsState.checks[cb.dataset.item];
    tclocsState.date = today();
    if (!store.set(KEYS.tclocs, tclocsState)) toast('Could not save: storage is unavailable in this browser.', { timeout: 4000 });
    updateTclocsProgress(true);
  });

  $('#tclocs-reset').addEventListener('click', () => {
    openModal({
      title: 'Reset checklist?',
      html: '<p>This clears every tick so you can start a fresh pre-ride check. It cannot be undone.</p>',
      actions: [
        { label: 'Cancel' },
        { label: 'Reset', primary: true, run: () => {
          tclocsState = { checks: {}, date: null };
          store.del(KEYS.tclocs);
          renderTclocs();
          toast('Checklist reset');
        } }
      ]
    });
  });
  const printView = (view) => {
    const sec = $(`#view-${view}`);
    if (sec) sec.setAttribute('data-printing', '');
    window.print();
    if (sec) setTimeout(() => sec.removeAttribute('data-printing'), 500);
  };
  $('#tclocs-print').addEventListener('click', () => printView('tclocs'));
  $('#emergency-print').addEventListener('click', () => printView('emergency'));

  /* ------------------------------------------------------------------
     Model database
  ------------------------------------------------------------------ */
  const SCOOTER_OIL = 'SAE 10W-40, JASO MB (scooter)';
  const MANUAL_OIL = 'SAE 10W-40, JASO MA / MA2 (wet clutch)';
  const FUEL = 'Unleaded RON 91+ (higher octane is fine)';
  const MODELS = [
    // 125cc CVT — Blue Core / Blue Core Hybrid
    { id: 'mio-i125', name: 'Mio i125 / i125 S', cls: 'cvt125', cc: 125, cooling: 'Air-cooled', engine: '125cc Blue Core, fuel-injected', trans: 'CVT automatic', features: ['Blue Core engine', 'Fuel injection', 'Everyday commuter'], f: 25, rs: 29, rp: 33, fuel: FUEL, oil: SCOOTER_OIL },
    { id: 'mio-soul', name: 'Mio Soul i125 / i125 S', cls: 'cvt125', cc: 125, cooling: 'Air-cooled', engine: '125cc Blue Core, fuel-injected', trans: 'CVT automatic', features: ['Blue Core engine', 'Comfortable seat & step-through', 'Easy low-speed handling'], f: 25, rs: 29, rp: 33, fuel: FUEL, oil: SCOOTER_OIL },
    { id: 'mio-gear', name: 'Mio Gear S Hybrid', cls: 'cvt125', cc: 125, cooling: 'Air-cooled', engine: '125cc Blue Core Hybrid', trans: 'CVT automatic', features: ['Blue Core Hybrid', 'Stop & Start System', 'Power assist', 'Utility storage'], f: 25, rs: 29, rp: 33, fuel: FUEL, oil: SCOOTER_OIL,
      notes: ['2026 Mio Gear S: 125cc air-cooled Blue Core Hybrid with a Smart Motor Generator that gives a small electric boost at take-off, mainly on inclines.', 'Stop & Start System: the engine shuts off at idle and restarts when you open the throttle. Keep your feet down at stops and be ready for the restart.', 'Disc front / drum rear brakes. 110/70-12 tubeless tires on 12-inch alloy wheels. About 5.1 L fuel tank and 18.6 L under-seat storage. Kerb weight about 95-96 kg.'] },
    { id: 'mio-gravis', name: 'Mio Gravis (Y-Connect)', cls: 'cvt125', cc: 125, cooling: 'Air-cooled', engine: '125cc Blue Core Hybrid', trans: 'CVT automatic', features: ['Y-Connect smartphone link', 'Blue Core Hybrid', 'Larger-wheel stability'], f: 25, rs: 29, rp: 33, fuel: FUEL, oil: SCOOTER_OIL },
    { id: 'mio-fazzio', name: 'Mio Fazzio', cls: 'cvt125', cc: 125, cooling: 'Air-cooled', engine: '125cc Blue Core Hybrid', trans: 'CVT automatic', features: ['Retro styling', 'Blue Core Hybrid', 'Light steering'], f: 25, rs: 29, rp: 33, fuel: FUEL, oil: SCOOTER_OIL },
    // 155cc CVT / YECVT
    { id: 'lexi', name: 'Lexi LX 155', cls: 'cvt155', cc: 155, cooling: 'Liquid-cooled', engine: '155cc Blue Core with VVA', trans: 'CVT automatic', features: ['VVA (Variable Valve Actuation)', 'Flat floorboard', 'Sporty urban scooter'], f: 29, rs: 33, rp: 36, spec: 'Zigwheels PH listing: 4.2 L tank, 1.0 L oil, front disc and rear drum, 90/90-14 front and 100/90-14 rear tubeless, 116 kg kerb, 770 mm seat, 135 mm ground clearance. Verify against your own bike.', fuel: FUEL, oil: SCOOTER_OIL,
      notes: ['155cc liquid-cooled VVA engine with CVT automatic and a flat footboard. Roll on the throttle smoothly: the VVA surge arrives in the upper mid-range.', 'Earlier sources disagreed on some Lexi figures, so the published listing is shown under Published specs. ABS/TCS fitment may differ by trim. Check your own bike and owner\'s manual.'] },
    { id: 'aerox', name: 'Aerox 155', cls: 'cvt155', cc: 155, cooling: 'Liquid-cooled', engine: '155cc Blue Core with VVA', trans: 'CVT automatic', features: ['VVA', 'Sport scooter chassis', 'Rear disc brake', 'Single-channel ABS', 'TCS', 'Stop & Start System', 'USB-C socket'], f: 29, rs: 33, rp: 36, spec: 'Zigwheels PH listing (Standard): 5.5 L tank, 1.0 L oil, front and rear disc, 110/80-14 front and 140/70-14 rear tubeless, 130 kg kerb, 790 mm seat, 145 mm ground clearance. The SP is not listed separately.', fuel: FUEL, oil: SCOOTER_OIL,
      notes: ['All-new Aerox: 155cc liquid-cooled VVA engine, rear disc brake, single-channel ABS, traction control (TCS) and Stop & Start System.', 'Built-in USB-C socket and about 5.5 L fuel tank. Keep TCS on in the wet and use the Stop & Start System as described in Road & Weather.'] },
    { id: 'aerox-sp', name: 'Aerox SP', cls: 'cvt155', cc: 155, cooling: 'Liquid-cooled', engine: '155cc Blue Core with VVA', trans: 'YECVT automatic', features: ['VVA', 'YECVT: Touring / Sport modes', 'Three-level downshift', 'TFT display'], f: 29, rs: 33, rp: 36, fuel: FUEL, oil: SCOOTER_OIL,
      notes: ['Top Aerox variant with YECVT (electronically controlled CVT), a mode lever on the right handlebar and a three-level downshift button. See the YECVT trainer in Riding Techniques.'] },
    { id: 'nmax', name: 'NMAX 155 (Standard)', cls: 'cvt155', cc: 155, cooling: 'Liquid-cooled', engine: '155cc Blue Core with VVA', trans: 'CVT automatic', features: ['VVA', 'Maxi-scooter comfort', 'ABS', 'Large under-seat storage'], f: 29, rs: 33, rp: 36, spec: 'Zigwheels PH listing (Standard): 7.1 L tank, 1.0 L oil, front and rear disc, 110/70-13 front and 130/70-13 rear tubeless, 131 kg kerb. The Tech MAX is not listed separately.', fuel: FUEL, oil: SCOOTER_OIL },
    { id: 'nmax-tech', name: 'NMAX Tech MAX', cls: 'cvt155', cc: 155, cooling: 'Liquid-cooled', engine: '155cc Blue Core with VVA', trans: 'YECVT automatic', features: ['VVA', 'YECVT: Touring / Sport modes', 'Three-level downshift', 'Smart Key', 'Y-Connect', 'TCS & ABS'], f: 29, rs: 33, rp: 36, fuel: FUEL, oil: SCOOTER_OIL, smart: true,
      notes: ['YECVT with a mode lever on the right handlebar and a three-level downshift button. See the YECVT trainer in Riding Techniques.', 'Smart Key: learn the Emergency Mode start in Emergency Help, and keep a photo of your ID card.'] },
    // 125cc manual / utility / trail
    { id: 'ytx125', name: 'YTX 125', cls: 'manual', cc: 125, cooling: 'Air-cooled', engine: '125cc single-cylinder', trans: 'Manual gearbox', features: ['Utility / trail styling', 'Tough rugged build', 'Wet clutch'], f: 25, rs: 29, rp: 33, fuel: FUEL, oil: MANUAL_OIL },
    { id: 'xtz125', name: 'XTZ 125', cls: 'manual', cc: 125, cooling: 'Air-cooled', engine: '125cc single-cylinder', trans: 'Manual gearbox', features: ['Light dual-purpose trail bike', 'High ground clearance', 'Wet clutch'], f: 25, rs: 28, rp: 32, fuel: FUEL, oil: MANUAL_OIL },
    // 155cc manual — VVA, 6-speed
    { id: 'sniper', name: 'Sniper 155 / R', cls: 'manual', cc: 155, cooling: 'Liquid-cooled', engine: '155cc Blue Core with VVA', trans: '6-speed manual, assist & slipper clutch', features: ['VVA', '6-speed', 'Assist & slipper clutch', 'Underbone agility'], f: 29, rs: 32, rp: 36, spec: 'Zigwheels PH listing: 5.4 L tank, 1.10 L oil, front and rear disc, 90/80-17 front and 120/70-17 rear, 119 kg kerb, 17.7 hp, 14.4 Nm.', fuel: FUEL, oil: MANUAL_OIL },
    { id: 'r15', name: 'YZF-R15', cls: 'manual', cc: 155, cooling: 'Liquid-cooled', engine: '155cc Blue Core with VVA', trans: '6-speed manual, assist & slipper clutch', features: ['VVA', 'Assist & slipper clutch', 'Traction Control (TCS)', 'Dual-channel ABS', 'Sport fairing'], f: 29, rs: 33, rp: 36, fuel: FUEL, oil: MANUAL_OIL },
    { id: 'r15m', name: 'YZF-R15M', cls: 'manual', cc: 155, cooling: 'Liquid-cooled', engine: '155cc Blue Core with VVA', trans: '6-speed manual, quickshifter, assist & slipper clutch', features: ['VVA', 'Quickshifter', 'Traction Control (TCS)', 'Dual-channel ABS', 'Sport fairing'], f: 29, rs: 33, rp: 36, fuel: FUEL, oil: MANUAL_OIL },
    { id: 'mt15', name: 'MT-15', cls: 'manual', cc: 155, cooling: 'Liquid-cooled', engine: '155cc Blue Core with VVA', trans: '6-speed manual, assist & slipper clutch', features: ['VVA', 'Naked street fighter', 'Assist & slipper clutch', 'ABS'], f: 29, rs: 33, rp: 36, fuel: FUEL, oil: MANUAL_OIL },
    { id: 'xsr155', name: 'XSR155', cls: 'manual', cc: 155, cooling: 'Liquid-cooled', engine: '155cc Blue Core with VVA', trans: '6-speed manual, assist & slipper clutch', features: ['VVA', 'Neo-retro styling', 'Assist & slipper clutch', 'ABS'], f: 29, rs: 33, rp: 36, fuel: FUEL, oil: MANUAL_OIL },
    { id: 'wr155r', name: 'WR155R', cls: 'manual', cc: 155, cooling: 'Liquid-cooled', engine: '155cc Blue Core with VVA', trans: '6-speed manual, assist & slipper clutch', features: ['VVA', 'Dual-sport', 'Long-travel suspension', 'ABS'], f: 25, rs: 29, rp: 33, fuel: FUEL, oil: MANUAL_OIL }
  ];
  const CLASS_TAG = { cvt125: '125cc CVT', cvt155: '155cc CVT/YECVT', manual: 'Manual' };

  const modelState = { q: '', cls: 'all' };

  function modelMatches(m) {
    if (modelState.cls !== 'all' && m.cls !== modelState.cls) return false;
    const q = modelState.q.trim().toLowerCase();
    if (!q) return true;
    const hay = [m.name, CLASS_TAG[m.cls], m.cc + 'cc', m.cooling, m.engine, m.trans, m.features.join(' '), m.fuel, m.oil].join(' ').toLowerCase();
    return q.split(/\s+/).every((word) => hay.includes(word));
  }

  function renderModels() {
    const list = $('#model-list');
    const res = MODELS.filter(modelMatches);
    list.setAttribute('aria-busy', 'false');
    $('#model-empty').hidden = res.length > 0;
    list.hidden = res.length === 0;
    $('#model-count').textContent = res.length === MODELS.length
      ? `Showing all ${MODELS.length} models`
      : `${res.length} of ${MODELS.length} models match`;
    $$('#model-chips .chip').forEach((c) => c.setAttribute('aria-pressed', String(c.dataset.class === modelState.cls)));

    const cards = res.map((m) => `<article class="model-card">
      <h3>${esc(m.name)}</h3>
      <div class="tags"><span class="tag">${esc(CLASS_TAG[m.cls])}</span><span class="tag">${esc(m.cooling)}</span></div>
      <p class="muted small">${esc(m.engine)} · ${esc(m.trans)}</p>
      <div class="psi-grid" role="group" aria-label="Tire pressure in PSI for ${esc(m.name)}">
        <div><strong>${m.f}</strong><span>Front</span></div>
        <div><strong>${m.rs}</strong><span>Rear solo</span></div>
        <div><strong>${m.rp}</strong><span>Rear pillion</span></div>
      </div>
      <button type="button" class="btn btn-secondary" data-model="${m.id}" aria-label="Details for ${esc(m.name)}">Details</button>
    </article>`).join('');

    const rows = res.map((m) => `<tr>
      <th scope="row">${esc(m.name)}</th>
      <td>${esc(CLASS_TAG[m.cls])}</td>
      <td>${esc(m.engine)}</td>
      <td>${esc(m.trans)}</td>
      <td>${m.f} / ${m.rs} / ${m.rp}</td>
      <td>${esc(m.fuel)}</td>
      <td><button type="button" class="link-btn" data-model="${m.id}" aria-label="Details for ${esc(m.name)}">Details</button></td>
    </tr>`).join('');

    list.className = 'model-list has-table';
    list.innerHTML = `<div class="model-cards">${cards}</div>
      <div class="model-table-wrap table-wrap"><table class="table">
        <caption class="sr-only">Yamaha 120-180cc model specifications and tire pressure in PSI (front / rear solo / rear pillion)</caption>
        <thead><tr><th scope="col">Model</th><th scope="col">Class</th><th scope="col">Engine</th><th scope="col">Transmission</th><th scope="col">PSI F / R solo / R pillion</th><th scope="col">Fuel</th><th scope="col"><span class="sr-only">Details</span></th></tr></thead>
        <tbody>${rows}</tbody></table></div>`;
  }

  function showModelDetails(id) {
    const m = MODELS.find((x) => x.id === id);
    if (!m) return;
    const kmUnit = m.cls === 'manual' ? 'rpm' : 'speed';
    openModal({
      title: m.name,
      html: `<dl>
        <dt>Class</dt><dd>${esc(CLASS_TAG[m.cls])} · ${m.cc}cc · ${esc(m.cooling)}</dd>
        <dt>Engine</dt><dd>${esc(m.engine)}</dd>
        <dt>Transmission</dt><dd>${esc(m.trans)}</dd>
        <dt>Highlights</dt><dd>${esc(m.features.join(' · '))}</dd>
        ${m.notes ? `<dt>Riding notes</dt><dd>${m.notes.map((n) => `<span style="display:block;margin-block-end:6px">${esc(n)}</span>`).join('')}</dd>` : ''}
        <dt>Tire PSI (cold)</dt><dd>Front ${m.f} · Rear solo ${m.rs} · Rear pillion ${m.rp}</dd>
        <dt>Fuel</dt><dd>${esc(m.fuel)}</dd>
        <dt>Engine oil</dt><dd>${esc(m.oil)}</dd>
        ${m.spec ? `<dt>Published specs</dt><dd>${esc(m.spec)}</dd>` : ''}
        <dt>Oil change</dt><dd>First service at about 1,000 km, then roughly every 3,000-4,000 km, or as your manual and shop advise.</dd>
        <dt>Break-in</dt><dd>0-500 km: ${m.cls === 'manual' ? 'stay under about 5,000 rpm and half throttle' : 'stay under about 50 km/h and half throttle'}. 500-1,000 km: ${m.cls === 'manual' ? 'up to about 7,000 rpm' : 'up to about 70 km/h'} with varied ${kmUnit}. Avoid full throttle and hard launches throughout.</dd>
      </dl>
      <p class="muted small" style="margin-block-start:12px">Reference values only. The tire placard and your owner's manual take priority.</p>`,
      actions: [{ label: 'Close', primary: true }]
    });
  }

  $('#model-list').addEventListener('click', (e) => {
    const b = e.target.closest('[data-model]');
    if (b) showModelDetails(b.dataset.model);
  });
  $('#model-search').addEventListener('input', (e) => { modelState.q = e.target.value; renderModels(); });
  $('#model-chips').addEventListener('click', (e) => {
    const c = e.target.closest('.chip');
    if (!c) return;
    modelState.cls = c.dataset.class;
    renderModels();
  });
  $('#model-reset').addEventListener('click', () => {
    modelState.q = ''; modelState.cls = 'all';
    $('#model-search').value = '';
    renderModels();
    $('#model-search').focus();
  });

  /* ------------------------------------------------------------------
     Calculators
  ------------------------------------------------------------------ */
  function setFieldError(input, errEl, msg) {
    if (msg) { errEl.textContent = msg; errEl.hidden = false; input.setAttribute('aria-invalid', 'true'); }
    else { errEl.textContent = ''; errEl.hidden = true; input.removeAttribute('aria-invalid'); }
  }
  const fmt = (n) => (n >= 100 ? Math.round(n) : Math.round(n * 10) / 10);

  // Stopping distance
  $('#stop-form').addEventListener('submit', (e) => {
    e.preventDefault();
    const input = $('#stop-speed'), err = $('#stop-speed-err'), out = $('#stop-result');
    const v = Number(input.value);
    if (input.value === '' || !Number.isFinite(v) || v < 10 || v > 120) {
      setFieldError(input, err, 'Enter a speed between 10 and 120 km/h.');
      out.innerHTML = ''; input.focus(); return;
    }
    setFieldError(input, err, '');
    const mu = Number($('#stop-surface').value), t = Number($('#stop-react').value);
    const ms = v / 3.6;
    const react = ms * t;
    const brake = (ms * ms) / (2 * mu * 9.81);
    const total = react + brake;
    const lengths = total / 2.0;
    const level = total > 45 ? 'callout-danger' : total > 25 ? 'callout-warn' : 'callout-ok';
    out.innerHTML = `<div class="metric-row">
        <div class="metric"><strong>${fmt(react)} m</strong><span>Reaction</span></div>
        <div class="metric"><strong>${fmt(brake)} m</strong><span>Braking</span></div>
        <div class="metric"><strong>${fmt(total)} m</strong><span>Total</span></div>
      </div>
      <div class="callout ${level}">${icon('i-info')}<span>At ${fmt(v)} km/h you need about <strong>${fmt(total)} m</strong> to stop, roughly ${Math.round(lengths)} motorcycle lengths. Doubling your speed makes braking distance about <strong>four times</strong> longer.</span></div>`;
  });

  // Flood decision aid
  const FLOOD_LIMITS = { cvt: { caution: 5, high: 10 }, manual: { caution: 8, high: 15 } };
  $('#flood-form').addEventListener('submit', (e) => {
    e.preventDefault();
    const input = $('#flood-depth'), err = $('#flood-depth-err'), out = $('#flood-result');
    const d = Number(input.value);
    if (input.value === '' || !Number.isFinite(d) || d < 0 || d > 100) {
      setFieldError(input, err, 'Enter a depth between 0 and 100 cm.');
      out.innerHTML = ''; input.focus(); return;
    }
    setFieldError(input, err, '');
    const lim = FLOOD_LIMITS[$('#flood-class').value];
    const unknown = $('#flood-unknown').checked;
    let cls, title, text, ic;
    if (unknown) {
      cls = 'callout-danger'; ic = 'i-alert'; title = 'Do not ride through';
      text = 'Moving water or an unseen road surface hides holes and can sweep the bike away. Turn around or wait.';
    } else if (d <= lim.caution) {
      cls = 'callout-warn'; ic = 'i-alert'; title = 'Caution: ride slowly';
      text = `At ${fmt(d)} cm: walk pace in a low gear (or steady throttle on a CVT), no stopping, keep the throttle steady, no bow wave. Test your brakes afterwards by dragging them lightly.`;
    } else if (d <= lim.high) {
      cls = 'callout-warn'; ic = 'i-alert'; title = 'High risk: avoid if you can';
      text = `At ${fmt(d)} cm water may reach air intakes, belt vents or the exhaust outlet. Only cross still water you can see through, and walk the bike. Otherwise turn back.`;
    } else {
      cls = 'callout-danger'; ic = 'i-alert'; title = 'Do not ride through';
      text = `At ${fmt(d)} cm the water is above safe limits for this bike. Hydrolock and electrical damage are likely. Find another route.`;
    }
    out.innerHTML = `<div class="callout ${cls}">${icon(ic)}<span><strong>${title}.</strong> ${esc(text)}</span></div>`;
  });

  // Break-in assistant
  $('#break-form').addEventListener('submit', (e) => {
    e.preventDefault();
    const input = $('#break-odo'), err = $('#break-odo-err'), out = $('#break-result');
    const odo = Number(input.value);
    if (input.value === '' || !Number.isFinite(odo) || odo < 0 || odo > 100000) {
      setFieldError(input, err, 'Enter your odometer reading in km (0 to 100,000).');
      out.innerHTML = ''; input.focus(); return;
    }
    setFieldError(input, err, '');
    const manual = $('#break-class').value === 'manual';
    let cls, title, text;
    if (odo < 500) {
      cls = 'callout-warn'; title = `Stage 1 (0-500 km): ${Math.round(500 - odo)} km to go`;
      text = manual ? 'Keep revs below about 5,000 rpm and throttle under half. Vary your rpm, shift early and do not lug the engine. No full-throttle launches.'
                    : 'Keep speed under about 50 km/h and throttle under half. Vary your speed, avoid long steady cruising and hard launches.';
    } else if (odo < 1000) {
      cls = 'callout-warn'; title = `Stage 2 (500-1,000 km): ${Math.round(1000 - odo)} km to first service`;
      text = manual ? 'You may use up to about 7,000 rpm and three-quarter throttle. Still avoid sustained high revs and the VVA zone held for long.'
                    : 'You may use up to about 70 km/h and three-quarter throttle. Keep varying speed; avoid sustained full throttle.';
    } else if (odo < 1500) {
      cls = 'callout-info'; title = 'First service is due now';
      text = 'Book your first service (about 1,000 km): engine oil and filter, ' + (manual ? 'chain and cable adjustment, bolt torque check.' : 'final-drive (gear) oil, CVT check and bolt torque check.') + ' After this the engine can be used normally.';
    } else {
      cls = 'callout-ok'; title = 'Break-in complete';
      text = 'Ride normally and follow your manual\'s service intervals. Typical oil changes are about every 3,000-4,000 km.';
    }
    out.innerHTML = `<div class="callout ${cls}">${icon('i-info')}<span><strong>${esc(title)}.</strong> ${esc(text)}</span></div>`;
  });

  /* ------------------------------------------------------------------
     Tabs & accordions
  ------------------------------------------------------------------ */
  $$('[data-tabs]').forEach((root) => {
    const tabs = $$('[role="tab"]', root);
    const panels = tabs.map((t) => $(`#${t.getAttribute('aria-controls')}`));
    const select = (idx, focus) => {
      tabs.forEach((t, i) => {
        const on = i === idx;
        t.setAttribute('aria-selected', String(on));
        t.tabIndex = on ? 0 : -1;
        panels[i].hidden = !on;
      });
      if (focus) tabs[idx].focus();
      tabs[idx].scrollIntoView({ block: 'nearest', inline: 'nearest' });
    };
    tabs.forEach((t, i) => {
      t.addEventListener('click', () => select(i, false));
      t.addEventListener('keydown', (e) => {
        let n = null;
        if (e.key === 'ArrowRight') n = (i + 1) % tabs.length;
        else if (e.key === 'ArrowLeft') n = (i - 1 + tabs.length) % tabs.length;
        else if (e.key === 'Home') n = 0;
        else if (e.key === 'End') n = tabs.length - 1;
        if (n !== null) { e.preventDefault(); select(n, true); }
      });
    });
  });

  $$('[data-accordion]').forEach((root) => {
    root.addEventListener('click', (e) => {
      const btn = e.target.closest('.acc-btn');
      if (!btn || !root.contains(btn)) return;
      const open = btn.getAttribute('aria-expanded') === 'true';
      btn.setAttribute('aria-expanded', String(!open));
      const panel = document.getElementById(btn.getAttribute('aria-controls'));
      if (panel) panel.hidden = open;
    });
  });

  /* ------------------------------------------------------------------
     Hash router
  ------------------------------------------------------------------ */
  const ROUTES = {
    home: 'Home',
    techniques: 'Riding Techniques',
    scenarios: 'Road & Weather Scenarios',
    tclocs: 'Pre-Ride T-CLOCS Checklist',
    models: 'Models & Tire Pressure',
    emergency: 'Emergency Help'
  };
  const APP_TITLE = 'November 2026 Yamaha Motorcycle 120-180cc Driving Guide';
  let firstRoute = true;

  function parseHash() {
    const raw = location.hash.replace(/^#/, '');
    const [name, query = ''] = raw.split('?');
    return { name: ROUTES[name] ? name : 'home', params: new URLSearchParams(query), valid: !!ROUTES[name] || raw === '' };
  }

  function route() {
    const { name, params, valid } = parseHash();
    if (!valid) history.replaceState(null, '', '#home');
    $$('.view').forEach((v) => { v.hidden = v.dataset.view !== name; });
    $$('[data-route]').forEach((a) => {
      const active = a.dataset.route === name || a.dataset.also === name;
      if (active) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
    });
    document.title = name === 'home' ? APP_TITLE : `${ROUTES[name]} · Yamaha 120-180 Guide`;

    if (name === 'models') {
      const c = params.get('class');
      if (c && (CLASS_TAG[c])) { modelState.cls = c; renderModels(); }
    }
    window.scrollTo({ top: 0, behavior: 'auto' });
    if (!firstRoute) {
      const h = $(`#view-${name} h1`);
      if (h) h.focus({ preventScroll: true });
    }
    firstRoute = false;
  }
  window.addEventListener('hashchange', route);

  /* ------------------------------------------------------------------
     Onboarding & install
  ------------------------------------------------------------------ */
  const onboard = $('#onboard');
  if (store.get(KEYS.onboard, false)) onboard.hidden = true;
  $('#onboard-close').addEventListener('click', () => {
    onboard.hidden = true;
    store.set(KEYS.onboard, true);
    toast('Quick start hidden. You can always find it in the guide modules.', { timeout: 2800 });
  });

  const installBtn = $('#install-btn');
  const installCard = $('#install-card');
  const standalone = () => window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone === true;
  const isIOS = () => /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  let deferredPrompt = null;

  function updateInstallUI() {
    const canInstall = !standalone() && (deferredPrompt || isIOS());
    installBtn.hidden = !canInstall;
    installCard.hidden = !(canInstall && !store.get(KEYS.installDismissed, false));
  }

  function showIOSInstall() {
    openModal({
      title: 'Add to Home Screen',
      html: `<p>Install this guide on your iPhone or iPad for one-tap, offline access:</p>
        <ol class="steps">
          <li>Tap the <strong>Share</strong> button ${icon('i-share', 18)} in Safari's toolbar.</li>
          <li>Scroll down and tap <strong>Add to Home Screen</strong>.</li>
          <li>Tap <strong>Add</strong> in the top corner. Done!</li>
        </ol>`,
      actions: [{ label: 'Got it', primary: true, run: () => store.set(KEYS.iosDismissed, true) }],
      onClose: () => store.set(KEYS.iosDismissed, true)
    });
  }

  async function triggerInstall() {
    if (deferredPrompt) {
      const p = deferredPrompt;
      deferredPrompt = null;
      p.prompt();
      try {
        const choice = await p.userChoice;
        if (choice && choice.outcome === 'accepted') toast('Installing…', { timeout: 2000 });
      } catch (e) { /* ignored */ }
      updateInstallUI();
    } else if (isIOS()) {
      showIOSInstall();
    }
  }
  installBtn.addEventListener('click', triggerInstall);
  $('#install-card-btn').addEventListener('click', triggerInstall);
  $('#install-card-close').addEventListener('click', () => { store.set(KEYS.installDismissed, true); updateInstallUI(); });

  window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); deferredPrompt = e; updateInstallUI(); });
  window.addEventListener('appinstalled', () => { deferredPrompt = null; updateInstallUI(); toast('Installed. Find it on your home screen.', { timeout: 3500 }); });
  updateInstallUI();
  if (isIOS() && !standalone() && !store.get(KEYS.iosDismissed, false)) setTimeout(() => { if (modalRoot.hidden) showIOSInstall(); }, 4000);

  /* ------------------------------------------------------------------
     Online / offline status
  ------------------------------------------------------------------ */
  const netPill = $('#net-pill');
  function updateNet(announce) {
    const online = navigator.onLine;
    netPill.classList.toggle('pill-online', online);
    netPill.classList.toggle('pill-offline', !online);
    $('#net-text').textContent = online ? 'Online' : 'Offline';
    $('#net-icon').setAttribute('href', online ? '#i-wifi' : '#i-wifi-off');
    $('#offline-banner').hidden = online;
    if (announce) toast(online ? 'Back online' : 'You are offline. The guide still works.', { timeout: 2600 });
  }
  window.addEventListener('online', () => updateNet(true));
  window.addEventListener('offline', () => updateNet(true));
  updateNet(false);

  /* ------------------------------------------------------------------
     Service worker + offline readiness + update toast
  ------------------------------------------------------------------ */
  const readyBadge = $('#ready-badge');
  function setReady(state, text, iconId) {
    readyBadge.className = `badge ${state === 'ok' ? 'badge-ok' : state === 'warn' ? 'badge-warn' : 'badge-neutral'}`;
    $('#ready-text').textContent = text;
    $('#ready-icon').setAttribute('href', `#${iconId}`);
  }

  async function checkOfflineReady() {
    if (!('serviceWorker' in navigator) || !('caches' in window)) { setReady('warn', 'Offline mode not supported here', 'i-alert'); return; }
    try {
      const keys = await caches.keys();
      if (keys.some((k) => k.startsWith('ymg-'))) setReady('ok', 'Ready offline', 'i-ok');
      else setReady('neutral', 'Preparing offline copy…', 'i-refresh');
    } catch (e) { setReady('warn', 'Offline status unknown', 'i-alert'); }
  }

  if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1')) {
    const hadController = !!navigator.serviceWorker.controller;
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('./sw.js', { scope: './' }).then((reg) => {
        navigator.serviceWorker.ready.then(() => setTimeout(checkOfflineReady, 400));
        reg.addEventListener('updatefound', () => {
          const sw = reg.installing;
          if (!sw) return;
          sw.addEventListener('statechange', () => {
            if (sw.state === 'installed' && navigator.serviceWorker.controller) showUpdateToast();
          });
        });
      }).catch(() => setReady('warn', 'Offline copy could not be saved', 'i-alert'));
    });
    let updateShown = false;
    const showUpdateToast = () => {
      if (updateShown) return;
      updateShown = true;
      toast('New guide version available', { timeout: 0, action: { label: 'Reload', run: () => location.reload() } });
    };
    navigator.serviceWorker.addEventListener('message', (e) => {
      if (e.data && e.data.type === 'SW_UPDATED' && hadController) showUpdateToast();
    });
  } else {
    setReady('warn', location.protocol === 'file:' ? 'Open via a web address for offline mode' : 'Offline mode unavailable', 'i-alert');
  }

  /* ------------------------------------------------------------------
     Init
  ------------------------------------------------------------------ */
  /* Small public API used by js/features.js */
  window.YMG = {
    $, $$, esc, icon, store, KEYS, toast, openModal, closeModal,
    MODELS, CLASS_TAG, CLASS_LABEL,
    getClass: () => bikeClass,
    setClass(cls) {
      if (!CLASS_TIPS[cls]) return;
      bikeClass = cls;
      store.set(KEYS.cls, bikeClass);
      renderClassTip();
      renderTclocs();
    },
    renderModels, renderTclocs,
    cycleTheme: () => themeBtn.click(),
    getTheme: () => theme,
    setTheme(t) { if (!THEME_META[t]) return; theme = t; store.set(KEYS.theme, theme); applyTheme(false); }
  };

  renderClassTip();
  renderTclocs();
  renderModels();
  route();
})();
