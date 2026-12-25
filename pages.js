/* Page toggle: Scoreboard / Family MLB / Stadiums. Each page loads on first open and rests while hidden. */
(() => {
  const V = '4';                                   // bump when stadium-data.js or stadiums.js changes
  const PAGES = ['scores', 'mlb', 'stadiums'];
  const el = id => document.getElementById(id);

  function showPage(){
    const h = location.hash.slice(1), page = PAGES.includes(h) ? h : 'scores';
    document.body.dataset.page = page;
    PAGES.forEach(p => {
      el('page-' + p).hidden = p !== page;
      const b = document.querySelector(`.pg[data-page="${p}"]`);
      if(p === page) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current');
    });
    if(page === 'mlb') openMlb();
    if(page === 'stadiums') openStadiums();
    dispatchEvent(new CustomEvent('pagechange', { detail: page }));
    scrollTo(0, 0);
  }

  const script = src => new Promise((ok, no) => {
    const s = document.createElement('script');
    s.src = `${src}?v=${V}`; s.onload = ok; s.onerror = () => { s.remove(); no(); };
    document.body.append(s);
  });
  let stadiums = null;
  function openStadiums(){
    stadiums ??= script('stadium-data.js').then(() => script('stadiums.js'))
      .catch(() => { stadiums = null; el('st-sub').textContent = "Couldn't load. Check your connection, then tap Stadiums again."; });
  }

  // The family MLB tracker is its own app on the same domain. Show it at full height so the page scrolls as one.
  let mlbOpen = false;
  function openMlb(){
    const f = el('mlbframe');
    if(mlbOpen){ try{ f.contentDocument.dispatchEvent(new Event('visibilitychange')); }catch(e){} return; }
    mlbOpen = true;
    f.addEventListener('load', () => {
      let d; try{ d = f.contentDocument; }catch(e){}
      if(!d?.body || !d.querySelector('#cards')){ f.style.height = '80vh'; return; }
      // It stops polling when its document is hidden, so report hidden while another page is showing
      Object.defineProperty(d, 'hidden', { configurable:true, get: () => document.hidden || document.body.dataset.page !== 'mlb' });
      const css = d.createElement('style');
      css.textContent = 'html{overflow:hidden}body{min-height:0!important;padding-bottom:.5rem!important}header{position:static!important;padding-top:1rem!important}.herdco-footer{display:none!important}';
      d.head.append(css);
      let last = 0;
      const fit = () => { const h = Math.ceil(d.body.getBoundingClientRect().height); if(h && h !== last) f.style.height = (last = h) + 'px'; };
      new ResizeObserver(fit).observe(d.body);
      fit();
    });
    f.src = f.dataset.src;
  }

  document.querySelectorAll('.pg').forEach(b => b.addEventListener('click', () => { history.replaceState(null, '', '#' + b.dataset.page); showPage(); }));
  addEventListener('hashchange', showPage);
  showPage();
})();
