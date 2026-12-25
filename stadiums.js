/* Page toggle (Scoreboard / Family MLB / Stadiums) and the stadium tracker. Needs stadium-data.js. */
(() => {
  // The Apps Script web app URL that syncs with the "MLB Stadium Tracker" Sheet (see apps-script/Stadiums.gs).
  // If it's empty, changes are kept on the device that made them.
  const API_URL = 'https://script.google.com/macros/s/AKfycbw2EgbY9IT5zLlQpgdTGZ83OzxgCIj_xv4D4ejhUFKUOv8ravvjq-YEP0r_Mr3H6MYT/exec';

  // Order here is the order of slices in a split dot. key = the letter used in stadium-data.js; col = Sheet header.
  const FAMILY = [
    { key:'L', col:'Levi',   name:'Dad',    team:'Rays',      color:'#0B0B0B' },
    { key:'A', col:'Ali',    name:'Mom',    team:'Brewers',   color:'#1F429E' },
    { key:'B', col:'Brady',  name:'Brady',  team:'Blue Jays', color:'#3FA2F2' },
    { key:'D', col:'Deacon', name:'Deacon', team:'Reds',      color:'#D50032' },
  ];
  const GOLD = '#F2B705';
  const REMOTE_KEY = 'stadiums-remote-v1', PENDING_KEY = 'stadiums-pending-v1', PASS_KEY = 'stadiums-passcode';

  const el = id => document.getElementById(id);
  const get = (k, d) => { try{ return JSON.parse(localStorage.getItem(k)) ?? d; }catch(e){ return d; } };
  const put = (k, v) => { try{ localStorage.setItem(k, JSON.stringify(v)); return true; }catch(e){ return false; } };
  const clean = s => FAMILY.map(f => f.key).filter(k => String(s || '').includes(k)).join('');

  /* ---------- page toggle ---------- */
  const PAGES = ['scores', 'mlb', 'stadiums'];
  function showPage(){
    const h = location.hash.slice(1), page = PAGES.includes(h) ? h : 'scores';
    document.body.dataset.page = page;
    PAGES.forEach(p => {
      el('page-' + p).hidden = p !== page;
      const b = document.querySelector(`.pg[data-page="${p}"]`);
      if(p === page) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current');
    });
    if(page === 'mlb') openMlb();
    if(page === 'stadiums') pull();
    scrollTo(0, 0);
  }

  // The family MLB tracker is its own app on the same domain. Show it at full height so the page scrolls as one.
  let mlbOpen = false;
  function openMlb(){
    if(mlbOpen) return;
    mlbOpen = true;
    const f = el('mlbframe');
    f.addEventListener('load', () => {
      let d; try{ d = f.contentDocument; }catch(e){}
      if(!d?.body || !d.querySelector('#cards')){ f.style.height = '80vh'; return; }
      const css = d.createElement('style');
      css.textContent = 'html{overflow:hidden}body{min-height:0!important;padding-bottom:.5rem!important}header{position:static!important;padding-top:1rem!important}.herdco-footer{display:none!important}';
      d.head.append(css);
      const fit = () => { f.style.height = Math.ceil(d.body.getBoundingClientRect().height) + 'px'; };
      new ResizeObserver(fit).observe(d.body);
      fit();
    });
    f.src = f.dataset.src;
  }

  /* ---------- who's been where ---------- */
  let remote = get(REMOTE_KEY, null);      // last copy of the Sheet: { id: 'LA' }
  let pending = get(PENDING_KEY, {});      // changes not in the Sheet yet
  const who = s => clean(s.id in pending ? pending[s.id] : remote && s.id in remote ? remote[s.id] : s.seed);
  const people = v => FAMILY.filter(f => v.includes(f.key));
  const names = v => v.length === FAMILY.length ? 'All four of us' : people(v).map(f => f.name).join(', ').replace(/, ([^,]*)$/, v.length > 2 ? ', and $1' : ' and $1');

  function dot(v, x, y, r){
    if(!v) return `<circle class="d0" cx="${x}" cy="${y}" r="${r * .72}"/>`;
    const p = people(v);
    if(p.length === FAMILY.length || p.length === 1)
      return `<circle class="ring" cx="${x}" cy="${y}" r="${r}" fill="${p.length === 1 ? p[0].color : GOLD}"/>`;
    const at = a => `${(x + r * Math.sin(a)).toFixed(2)},${(y - r * Math.cos(a)).toFixed(2)}`;
    const step = 2 * Math.PI / p.length;           // starts at the bottom, so two people split left / right
    return p.map((f, i) => `<path fill="${f.color}" d="M${x},${y}L${at(Math.PI + i*step)}A${r},${r} 0 0 1 ${at(Math.PI + (i+1)*step)}Z"/>`).join('')
      + p.map((f, i) => `<path class="cut" d="M${x},${y}L${at(Math.PI + i*step)}"/>`).join('')
      + `<circle class="ring" cx="${x}" cy="${y}" r="${r}" fill="none"/>`;
  }
  const icon = (v, size = 20) => `<svg class="sdot" width="${size}" height="${size}" viewBox="0 0 24 24" aria-hidden="true">${dot(v, 12, 12, 10)}</svg>`;

  function draw(){
    const all = STADIUMS.map(s => ({ ...s, v: who(s) }));
    const been = all.filter(s => s.v), togo = all.filter(s => !s.v), together = all.filter(s => s.v.length === FAMILY.length);
    el('st-sub').textContent = `${been.length} of ${all.length} visited, ${together.length} together`;
    el('st-map').innerHTML = `<path class="land" d="${MAP_OUTLINE}"/><path class="borders" d="${MAP_BORDERS}"/>`
      + [...togo, ...been].map(s => `<g><title>${s.park}: ${s.v ? names(s.v) : 'not yet'}</title>${dot(s.v, s.x, s.y, 11.5)}</g>`).join('');
    el('st-map').setAttribute('aria-label', `Map of the 30 MLB ballparks. ${been.length} visited. The same information is in the lists below.`);
    el('st-people').innerHTML = FAMILY.map(f => `<li>${icon(f.key, 22)}<span>${f.name}</span><b>${all.filter(s => s.v.includes(f.key)).length}</b></li>`).join('')
      + `<li>${icon('LABD', 22)}<span>All of us</span><b>${together.length}</b></li>`;
    const row = s => `<button type="button" class="strow" data-id="${s.id}">${icon(s.v, 24)}<span class="stn">${s.park}<small>${s.team}, ${s.city}</small></span><span class="stw">${s.v ? names(s.v).replace('All four of us', 'All of us') : ''}</span></button>`;
    const byPark = (a, b) => b.v.length - a.v.length || a.park.localeCompare(b.park);
    el('st-been').innerHTML = `<h2>Been there <span>${been.length}</span></h2>${been.sort(byPark).map(row).join('')}`;
    el('st-togo').innerHTML = `<h2>Still to go <span>${togo.length}</span></h2>${togo.sort(byPark).map(row).join('')}`;
    const n = Object.keys(pending).length;
    el('st-note').textContent = !API_URL ? 'Changes save on this device only until the Google Sheet is connected.'
      : n ? `${n} change${n > 1 ? 's' : ''} not in the Google Sheet yet. Open a stadium and save again to retry.` : '';
  }

  /* ---------- Google Sheet ---------- */
  async function call(opts){
    const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), 25000);
    let j;
    try{ j = await (await fetch(API_URL, { ...opts, signal: ctl.signal })).json(); }
    catch(e){ throw new Error("Couldn't reach the Google Sheet. Check your connection and try again."); }
    finally{ clearTimeout(t); }
    if(!j.ok) throw new Error(j.error || "The Google Sheet didn't accept that.");
    remote = j.visits; put(REMOTE_KEY, remote);
  }
  async function pull(){
    if(!API_URL) return;
    try{ await call({ cache:'no-store' }); draw(); }catch(e){ /* keep showing the last copy */ }
  }
  // Sends every waiting change. text/plain avoids a CORS preflight, which Apps Script can't answer.
  async function push(passcode){
    const sent = { ...pending };
    await call({ method:'POST', body: JSON.stringify({ passcode, changes: sent }) });
    Object.keys(sent).forEach(k => { if(pending[k] === sent[k]) delete pending[k]; });
    put(PENDING_KEY, pending); put(PASS_KEY, passcode);
  }

  /* ---------- details ---------- */
  const view = el('st-view');
  let viewing = '';
  function openView(id){
    const s = STADIUMS.find(x => x.id === id), v = who(s);
    viewing = id;
    el('sv-park').textContent = s.park;
    el('sv-team').textContent = `${s.team}, ${s.city}`;
    el('sv-dot').innerHTML = icon(v, 40);
    el('sv-who').innerHTML = FAMILY.map(f => { const y = v.includes(f.key);
      return `<li>${icon(y ? f.key : '', 22)}<span>${f.name}</span><em class="${y ? '' : 'no'}">${y ? 'Been there' : 'Not yet'}</em></li>`; }).join('');
    view.showModal();
  }
  el('sv-close').addEventListener('click', () => view.close());
  view.addEventListener('click', e => { if(e.target === view) view.close(); });
  el('sv-edit').addEventListener('click', () => { view.close(); openForm(viewing); });

  /* ---------- add / edit ---------- */
  const dlg = el('st-dlg'), form = el('st-form'), sel = el('st-pick');
  let picked = '';
  function drawForm(){
    el('st-prev').innerHTML = icon(picked, 40);
    document.querySelectorAll('#st-who button').forEach(b => b.setAttribute('aria-pressed', picked.includes(b.dataset.k)));
    const s = STADIUMS.find(x => x.id === sel.value);
    el('st-save').disabled = !s;
    el('st-clear').hidden = !s || !who(s);
  }
  function openForm(id){
    const s = STADIUMS.find(x => x.id === id);
    const opt = x => `<option value="${x.id}">${x.team}: ${x.park}</option>`;
    const by = f => STADIUMS.filter(f).map(opt).join('');
    sel.innerHTML = `<option value="">Pick a stadium</option><optgroup label="Still to go">${by(x => !who(x))}</optgroup><optgroup label="Been there">${by(x => who(x))}</optgroup>`;
    sel.value = id || '';
    picked = s ? who(s) : '';
    el('st-title').textContent = s ? s.park : 'Add stadium';
    el('st-pickrow').hidden = !!s;      // editing from a details card: the stadium is already chosen
    el('st-err').textContent = '';
    el('st-passrow').hidden = !API_URL || !!get(PASS_KEY, '');
    el('st-pass').value = get(PASS_KEY, '');
    drawForm();
    dlg.showModal();
  }
  async function save(v){
    const id = sel.value; if(!id) return;
    const err = el('st-err'), btn = el('st-save');
    pending[id] = v;
    const stored = put(PENDING_KEY, pending);
    draw();
    if(!API_URL){
      if(stored) dlg.close(); else err.textContent = "This browser is blocking saved data, so this change won't stick.";
      return;
    }
    btn.disabled = true; btn.textContent = 'Saving…'; err.textContent = '';
    try{ await push(el('st-pass').value.trim()); dlg.close(); }
    catch(e){
      err.textContent = e.message;
      if(/passcode/i.test(e.message)){ put(PASS_KEY, ''); el('st-passrow').hidden = false; el('st-pass').focus(); }
    }
    btn.disabled = false; btn.textContent = 'Save';
    draw();
  }

  el('st-who').innerHTML = FAMILY.map(f => `<button type="button" data-k="${f.key}" style="--pc:${f.color}" aria-pressed="false">${f.name}<small>${f.team}</small></button>`).join('');
  el('st-who').addEventListener('click', e => {
    const k = e.target.closest('button')?.dataset.k; if(!k) return;
    picked = clean(picked.includes(k) ? picked.replace(k, '') : picked + k); el('st-err').textContent = ''; drawForm();
  });
  sel.addEventListener('change', () => { const s = STADIUMS.find(x => x.id === sel.value); if(s && who(s)) picked = who(s); drawForm(); });
  form.addEventListener('submit', e => {
    e.preventDefault();
    if(!picked){ el('st-err').textContent = 'Pick who has been there.'; return; }
    save(picked);
  });
  el('st-clear').addEventListener('click', () => save(''));
  el('st-cancel').addEventListener('click', () => { const back = el('st-pickrow').hidden; dlg.close(); if(back) openView(sel.value); });
  dlg.addEventListener('click', e => { if(e.target === dlg) dlg.close(); });
  el('st-add').addEventListener('click', () => openForm(''));
  el('page-stadiums').addEventListener('click', e => { const r = e.target.closest('.strow'); if(r) openView(r.dataset.id); });
  // Dots are small on a phone, so a tap picks the nearest ballpark within reach.
  el('st-map').addEventListener('click', e => {
    const b = el('st-map').getBoundingClientRect(), k = 720 / b.width;
    const x = (e.clientX - b.left) * k, y = (e.clientY - b.top) * k;
    const near = STADIUMS.map(s => ({ id:s.id, d:Math.hypot(s.x - x, s.y - y) })).sort((a, b) => a.d - b.d)[0];
    if(near.d < 22 * k) openView(near.id);
  });

  document.querySelectorAll('.pg').forEach(b => b.addEventListener('click', () => { history.replaceState(null, '', '#' + b.dataset.page); showPage(); }));
  addEventListener('hashchange', showPage);
  draw();
  showPage();
})();
