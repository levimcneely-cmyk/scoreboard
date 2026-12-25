/* Backend for levimcneely.com/scoreboard/#stadiums
   Lives in the "MLB Stadium Tracker" Google Sheet. The Sheet stays the master copy.

   Setup
   1. In the Sheet: Extensions > Apps Script. Replace everything in the editor with this file and save.
   2. Project Settings (gear) > Script Properties > add PASSCODE with the code you want.
   3. Deploy > New deployment > Web app. Execute as: Me. Who has access: Anyone.
   4. Copy the web app URL into API_URL at the top of stadiums.js.
   To change this code later: Deploy > Manage deployments > edit > New version (keeps the URL). */

const TAB = 'Sheet1';
const PEOPLE = { Levi: 'L', Ali: 'A', Brady: 'B', Deacon: 'D' };   // Sheet header -> letter the page uses
const IDS = ['diamondbacks', 'athletics', 'braves', 'orioles', 'redsox', 'cubs', 'whitesox', 'reds', 'guardians', 'rockies',
  'tigers', 'astros', 'royals', 'angels', 'dodgers', 'marlins', 'brewers', 'twins', 'mets', 'yankees', 'phillies', 'pirates',
  'padres', 'giants', 'mariners', 'cardinals', 'rays', 'rangers', 'bluejays', 'nationals'];
const ALIAS = { indians: 'guardians', royales: 'royals' };         // spellings used in the Sheet

function teamId(name) {
  const n = String(name).toLowerCase().replace(/[^a-z]/g, '');
  const hit = IDS.concat(Object.keys(ALIAS)).find(id => n.endsWith(id));
  return hit ? ALIAS[hit] || hit : '';
}

function readSheet() {
  const sheet = SpreadsheetApp.getActive().getSheetByName(TAB);
  const values = sheet.getDataRange().getValues();
  const head = values[0].map(h => String(h).trim());
  const cols = {};
  Object.keys(PEOPLE).forEach(p => {
    const c = head.indexOf(p);
    if (c < 0) throw new Error('The Sheet is missing the ' + p + ' column.');
    cols[PEOPLE[p]] = c + 1;
  });
  const rows = {}, visits = {};
  values.forEach((r, i) => {
    const id = i && teamId(r[0]);
    if (!id) return;
    rows[id] = i + 1;
    visits[id] = Object.keys(cols).filter(k => Number(r[cols[k] - 1]) > 0).join('');
  });
  return { sheet, cols, rows, visits };
}

function reply(o) {
  return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
}

function doGet() {
  try { return reply({ ok: true, visits: readSheet().visits }); }
  catch (e) { return reply({ ok: false, error: e.message }); }
}

function doPost(e) {
  const lock = LockService.getScriptLock();
  try {
    lock.waitLock(15000);
    const body = JSON.parse(e.postData.contents);
    const cache = CacheService.getScriptCache(), misses = Number(cache.get('misses') || 0);
    if (misses >= 10) throw new Error('Too many wrong tries. Wait 15 minutes.');
    const code = PropertiesService.getScriptProperties().getProperty('PASSCODE');
    if (!code) throw new Error('No passcode is set in Script Properties yet.');
    if (String(body.passcode) !== code) {
      cache.put('misses', String(misses + 1), 900);
      throw new Error('That passcode didn\'t match.');
    }
    const s = readSheet(), changes = body.changes || {};
    Object.keys(changes).forEach(id => {
      if (!s.rows[id]) throw new Error('Couldn\'t find ' + id + ' in the Sheet.');
    });
    Object.keys(changes).forEach(id => {
      Object.keys(s.cols).forEach(k => {
        const on = String(changes[id]).includes(k);
        s.sheet.getRange(s.rows[id], s.cols[k]).setValue(on ? 1 : '').setBackground(on ? '#00ff00' : null);
      });
    });
    SpreadsheetApp.flush();
    return reply({ ok: true, visits: readSheet().visits });
  } catch (err) {
    return reply({ ok: false, error: err.message });
  } finally {
    lock.releaseLock();
  }
}
