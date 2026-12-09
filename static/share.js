// Shared plan page (read-only or write mode)
const MODE = document.body.dataset.mode;
let TOKEN = document.body.dataset.token;
const results = document.querySelector('#results'), errorBox = document.querySelector('#error'), loading = document.querySelector('#loading');
let SHARE = null, checksState = {}, lastUpdated = 0;

function debounce(fn, ms) { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); }; }
window.CHECK_HOOK = {
  readonly: MODE !== 'write',
  load: () => checksState,
  save: debounce(o => { checksState = o; shareApi(TOKEN, '/checks', 'PUT', {checks: o}).catch(() => {}); }, 500)
};
function showError(msg) { errorBox.textContent = msg; errorBox.classList.remove('hidden'); }

function apply(share) {
  SHARE = share; planData = share.data; setTreeName(planData); checksState = share.checks || {}; lastUpdated = share.updated;
  document.querySelector('#staleNote').classList.toggle('hidden', !share.data.stale);
  render(planData);
  results.classList.remove('hidden'); setActionsEnabled(true); showAskFab(MODE === 'write');
  if (MODE === 'write') { buildBriefForm(); renderSharePanel(document.querySelector('#sharePanel'), share, {
    onRotate: st => { location.href = shareUrl(st.write_token); }, onStop: () => { location.href = '/'; } }); }
}

// ---------- brief editor (write mode)
const FIELDS = [['event_type','What are you planning?','text'],['event_date','Event date','date'],['guests','Expected guests','number'],['budget','Total budget (₹)','number'],['location','Location / venue','text']];
function buildBriefForm() {
  const ev = SHARE.data.event, form = document.querySelector('#briefEdit');
  const loc = ev.location === 'Not specified' ? '' : ev.location;
  const val = {...ev, location: loc};
  const answers = Object.entries(ev.additional_details || {});
  form.innerHTML = `<div class="edit-grid">${FIELDS.map(([k, l, t]) => `<label>${l}<input name="${k}" type="${t}" value="${esc(val[k])}" ${t === 'number' ? 'min="1"' : ''}></label>`).join('')}</div>
    <label>Notes<textarea name="notes" rows="3">${esc(ev.notes || '')}</textarea></label>
    ${answers.length ? `<span class="step">FOLLOW-UP ANSWERS</span><div class="edit-grid" style="margin-top:10px">${answers.map(([k, v]) => `<label>${esc(k.replaceAll('_', ' '))}<input data-ans="${esc(k)}" value="${esc(v)}"></label>`).join('')}</div>` : ''}
    <div class="share-actions"><button type="button" class="secondary" id="saveBrief">Save brief</button><button type="button" class="primary" id="regenBtn">Save &amp; regenerate plan ↗</button><span class="privacy" id="briefMsg"></span></div>`;
  form.querySelector('#saveBrief').onclick = saveBrief;
  form.querySelector('#regenBtn').onclick = regenerate;
}
function readBrief() {
  const f = document.querySelector('#briefEdit'), b = {};
  FIELDS.forEach(([k]) => b[k] = f.elements[k].value.trim());
  b.notes = f.elements.notes.value.trim();
  b.answers = {}; f.querySelectorAll('[data-ans]').forEach(i => b.answers[i.dataset.ans] = i.value.trim());
  return b;
}
const briefMsg = t => { const m = document.querySelector('#briefMsg'); if (m) m.textContent = t || ''; };
async function saveBrief() {
  errorBox.classList.add('hidden'); briefMsg('Saving…');
  try { apply(await shareApi(TOKEN, '/brief', 'PUT', readBrief())); briefMsg('Saved ✓ — regenerate to refresh the plan.'); }
  catch (e) { briefMsg(''); showError(e.message); }
}
async function regenerate() {
  errorBox.classList.add('hidden'); results.classList.add('hidden'); loading.classList.remove('hidden');
  document.querySelectorAll('#briefEdit button').forEach(b => b.disabled = true);
  let stage = 0; setAgentStage(0);
  document.querySelector('#loadingTitle').textContent = stages[0][0]; document.querySelector('#loadingText').textContent = stages[0][1];
  const ticker = setInterval(() => { stage = Math.min(stage + 1, stages.length - 1); document.querySelector('#loadingTitle').textContent = stages[stage][0]; document.querySelector('#loadingText').textContent = stages[stage][1]; setAgentStage(stage); }, 8500);
  try {
    const r = await shareApi(TOKEN, '/regenerate', 'POST', readBrief());
    setAgentStage(99); apply(r); results.scrollIntoView({behavior: 'smooth'}); confetti();
  } catch (e) {
    showError(e.message);
    try { apply(await shareApi(TOKEN, '', 'GET')); } catch (_) { results.classList.remove('hidden'); }
  } finally { clearInterval(ticker); loading.classList.add('hidden'); document.querySelectorAll('#briefEdit button').forEach(b => b.disabled = false); }
}

// ---------- boot (+ light polling for read-only viewers so they see edits)
async function boot() {
  try { apply(await shareApi(TOKEN, '', 'GET')); }
  catch (e) { showError(e.message); }
}
boot();
if (MODE === 'read') setInterval(async () => {
  if (document.hidden) return;
  try { const s = await shareApi(TOKEN, '', 'GET'); if (s.updated !== lastUpdated) apply(s); }
  catch (e) { results.classList.add('hidden'); showError('This link is no longer available (sharing was stopped or made private).'); }
}, 30000);

// ---------- header menus + ask/update (write link only)
initExportMenu(); initCopyButton(); initTree();
if (MODE === 'write') {
  initShareMenu({
    ensure: async () => SHARE,
    changed: st => { location.href = shareUrl(st.write_token); },
    stopped: () => { location.href = '/'; }
  });
  initAsk({
    async send(message, history) { return shareApi(TOKEN, '/ask', 'POST', {message, history}); },
    apply(result) { SHARE.data = result; planData = result; document.querySelector('#staleNote').classList.add('hidden'); render(result); }
  });
}
