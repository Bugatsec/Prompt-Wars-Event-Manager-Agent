// /plan page: runs the agents (live orchestration view), then shows the finished plan.
const orch = $('#orch'), results = $('#results'), orchErr = $('#orchError');
const STEPS = [
  {id: 'mastermind', name: 'Mastermind', role: 'Breaks the event into workstreams and dependencies', img: 'mastermind'},
  {id: 'workhorse', name: 'Workhorse', role: 'Drafts the schedule, budget and checklist', img: 'workhorse'},
  {id: 'review', name: "Devil's Advocate", role: 'Reviews risks, overlaps and budget maths', img: 'devil'},
  {id: 'revision', name: 'Workhorse · revision', role: 'Fixes whatever the review flagged', img: 'workhorse'},
  {id: 'final', name: "Devil's Advocate · final check", role: 'Re-checks the revised plan', img: 'devil'}
];
const STATE_LABEL = {wait: 'WAITING', work: 'WORKING…', done: '✓ DONE', skip: 'NOT NEEDED'};
let shareState = null, t0 = 0, timerId = null;

// ---------------------------------------------------------------- orchestration view
function buildPipeline() {
  $('#pipeline').innerHTML = STEPS.map((s, i) => `
    <div class="pstep wait" data-id="${s.id}">
      <div class="pline"></div>
      <div class="avatar"><img src="/static/agents/${s.img}.svg" alt="${esc(s.name)}"></div>
      <div class="pbody"><div class="phead"><b>${esc(s.name)}</b><span class="pstate">${STATE_LABEL.wait}</span></div>
        <small>${esc(s.role)}</small><div class="pout"></div></div>
    </div>`).join('');
}
const mmss = ms => { const s = Math.floor(ms / 1000); return String(Math.floor(s / 60)).padStart(2, '0') + ':' + String(s % 60).padStart(2, '0'); };
function log(msg, cls = '') {
  const el = document.createElement('div'); if (cls) el.className = cls;
  el.innerHTML = `<time>${mmss(Date.now() - t0)}</time><span>${esc(msg)}</span>`;
  const host = $('#orchLog'); host.appendChild(el); host.scrollTop = host.scrollHeight;
}
function setProgress() {
  const all = [...document.querySelectorAll('.pstep')];
  const done = all.filter(e => e.classList.contains('done') || e.classList.contains('skip')).length;
  $('#orchProgress').style.width = Math.max(4, done / all.length * 100) + '%';
}
function onStage(ev) {
  const el = $(`.pstep[data-id="${ev.stage}"]`), meta = STEPS.find(s => s.id === ev.stage); if (!el) return;
  const state = ev.state === 'start' ? 'work' : ev.state === 'skipped' ? 'skip' : 'done';
  el.className = 'pstep ' + state;
  $('.pstate', el).textContent = STATE_LABEL[state] + (state === 'done' && ev.ms ? ` · ${(ev.ms / 1000).toFixed(1)}s` : '');
  if (ev.state === 'start') log(`${meta.name} started — ${meta.role.toLowerCase()}`);
  else {
    if (ev.summary) $('.pout', el).innerHTML = `<p>${esc(ev.summary)}</p>` + ((ev.items || []).length ? `<ul>${ev.items.map(i => `<li>${esc(i)}</li>`).join('')}</ul>` : '');
    log(`${meta.name}: ${ev.summary || 'finished'}`, state === 'skip' ? 'dim' : 'ok');
  }
  setProgress();
}
async function readStream(payload, onEvent) {
  const r = await fetch('/api/plan/stream', {method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify(payload)});
  if (!r.ok || !r.body) {
    if (r.ok) return null;                                   // streaming unsupported -> caller falls back
    const d = await r.json().catch(() => ({})); throw new Error(d.error || `Request failed (${r.status})`);
  }
  const reader = r.body.getReader(), dec = new TextDecoder(); let buf = '', final = null;
  const handle = line => { if (!line.trim()) return; const ev = JSON.parse(line); onEvent(ev); if (ev.type === 'done' || ev.type === 'error') final = ev; };
  for (;;) {
    const {value, done} = await reader.read(); if (done) break;
    buf += dec.decode(value, {stream: true}); let i;
    while ((i = buf.indexOf('\n')) >= 0) { handle(buf.slice(0, i)); buf = buf.slice(i + 1); }
  }
  handle(buf);
  return final;
}
function briefChips(b) {
  const loc = b.location ? `<span>📍 ${esc(b.location)}</span>` : '';
  $('#orchBrief').innerHTML = `<span>🎉 ${esc(b.event_type)}</span><span>📅 ${esc(prettyDate(b.event_date))}</span><span>👥 ${Number(b.guests).toLocaleString('en-IN')}</span><span>💰 ${money(b.budget)}</span>${loc}`;
}

async function runPlan(brief) {
  results.classList.add('hidden'); orchErr.classList.add('hidden'); orch.classList.remove('hidden');
  setActionsEnabled(false); showAskFab(false);
  $('#orchTitle').innerHTML = 'Building your <em>plan.</em>'; $('#orchLive').textContent = '● LIVE';
  $('#orchSub').textContent = 'Three agents are working through your brief one after another. This usually takes 30–90 seconds.';
  briefChips(brief); buildPipeline(); $('#orchLog').innerHTML = ''; $('#orchProgress').style.width = '4%';
  t0 = Date.now(); clearInterval(timerId); timerId = setInterval(() => $('#orchTimer').textContent = mmss(Date.now() - t0), 500);
  log('Brief received — handing it to the agents');
  try {
    let final = await readStream(brief, onStage);
    if (final === null) {                                    // fallback: no streaming, one request
      log('Live updates unavailable — waiting for the full plan…', 'dim');
      const r = await fetch('/api/plan', {method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify(brief)});
      const d = await r.json(); if (!r.ok) throw new Error(d.error || 'Request failed');
      final = {type: 'done', result: d};
    }
    if (!final) throw new Error('The connection closed before the plan was finished. Please try again.');
    if (final.type === 'error') throw new Error(final.error);
    document.querySelectorAll('.pstep').forEach(e => { if (e.classList.contains('work')) e.className = 'pstep done'; });
    setProgress(); $('#orchProgress').style.width = '100%';
    log('Plan assembled — opening it now', 'ok'); $('#orchLive').textContent = '✓ READY';
    $('#orchTitle').innerHTML = 'Your plan is <em>ready.</em>';
    clearInterval(timerId);
    lsSet('trio:last', final.result); lsDel('trio:share'); lsDel('trio:chat');
    try { sessionStorage.removeItem('trio:job'); } catch (e) {}
    shareState = null; resetAsk();
    await new Promise(r => setTimeout(r, 1100));
    showPlan(final.result, true);
  } catch (err) {
    clearInterval(timerId);
    document.querySelectorAll('.pstep.work').forEach(e => { e.className = 'pstep fail'; $('.pstate', e).textContent = 'FAILED'; });
    $('#orchLive').textContent = '✕ STOPPED'; log(err.message, 'bad');
    $('#orchErrorText').textContent = err.message; orchErr.classList.remove('hidden');
    $('#orchTitle').innerHTML = 'Hit a <em>snag.</em>';
    try { sessionStorage.removeItem('trio:job'); } catch (e) {}
  }
}

// ---------------------------------------------------------------- finished plan
function showPlan(data, fresh) {
  planData = data; setTreeName(data); orch.classList.add('hidden'); orchErr.classList.add('hidden');
  render(data); results.classList.remove('hidden');
  setActionsEnabled(true); showAskFab(true);
  scrollTo({top: 0, behavior: fresh ? 'smooth' : 'auto'});
  if (fresh) confetti();
}
function resetAsk() { askHistory = []; const l = $('#askLog'); if (l) { l.innerHTML = ''; initAskLog(); } }
function initAskLog() { askBubble('bot', 'Ask me anything about this plan — or tell me what to add or change and I’ll update it for you.'); }

// ---------------------------------------------------------------- sharing (lazy: a link is only created when the person asks)
const shareProvider = {
  async ensure() {
    if (shareState) return shareState;
    const saved = lsGet('trio:share');
    if (saved && saved.write_token) {
      try {
        const r = await shareApi(saved.write_token, '/plan', 'PUT', {data: planData});   // also proves the link still exists
        shareState = {read_token: r.read_token, write_token: r.write_token, public: r.public}; return shareState;
      } catch (e) { lsDel('trio:share'); }
    }
    const r = await fetch('/api/share', {method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify({data: planData})});
    const d = await r.json(); if (!r.ok) throw new Error(d.error || 'Could not create share link');
    shareState = d; lsSet('trio:share', d); return shareState;
  },
  changed(st) { lsSet('trio:share', st); },
  stopped() { shareState = null; lsDel('trio:share'); }
};
async function syncShare() {      // keep the shared copy equal to the plan after Ask/Update
  if (!shareState) return;
  try { await shareApi(shareState.write_token, '/plan', 'PUT', {data: planData}); } catch (e) {}
}

// ---------------------------------------------------------------- boot
function boot() {
  initTree();
  initExportMenu(); initShareMenu(shareProvider); initCopyButton();
  $('#editBtn')?.addEventListener('click', () => { location.href = '/?edit=1'; });
  initAsk({
    storeKey: 'trio:chat',
    async send(message, history) {
      const r = await fetch('/api/plan/ask', {method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify({message, history, data: planData})});
      const d = await r.json().catch(() => ({})); if (!r.ok) throw new Error(d.error || 'Request failed'); return d;
    },
    apply(result) { planData = result; lsSet('trio:last', result); render(result); syncShare(); }
  });
  let job = false; try { job = sessionStorage.getItem('trio:job') === '1'; } catch (e) {}
  const brief = lsGet('trio:brief'), last = lsGet('trio:last');
  $('#retryBtn').addEventListener('click', () => { const b = lsGet('trio:brief'); if (b) runPlan(b); else location.href = '/'; });
  if (job && brief) runPlan(brief);
  else if (last && last.plan) showPlan(last, false);
  else location.replace('/');
}
boot();
