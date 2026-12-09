const form = document.querySelector('#eventForm');
const loading = document.querySelector('#loading');
const errorBox = document.querySelector('#error');
const results = document.querySelector('#results');
const pages = [];
let currentPage = 0, questions = [], answers = {}, planData = null;
const stages = [
  ["Mastermind is breaking down your event.", "Mapping tasks and dependencies..."],
  ["Workhorse is building the plan.", "Drafting schedule, budget and checklist..."],
  ["Devil's Advocate is reviewing it.", "Checking for gaps, risks and budget issues..."],
  ["Workhorse is revising the plan.", "Applying the review feedback..."],
  ["Final review in progress.", "Checking the revised plan..."]
];
function esc(v) { return String(v ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])); }
function money(v) { return '₹' + Number(v || 0).toLocaleString('en-IN', {maximumFractionDigits:2}); }
function listEntries(items, fn) { return (items || []).map(fn).join('') || '<p class="privacy">No items returned.</p>'; }
function briefPayload() {
  const fd = new FormData(form);
  return Object.fromEntries(fd.entries());
}
function showPage(index, direction = 1) {
  const all = [...document.querySelectorAll('.wizard-page')];
  const old = all.find(el => el.classList.contains('active'));
  const next = all[index];
  if (!next || old === next) return;
  if (old) {
    old.classList.remove('active');
    old.classList.add(direction > 0 ? 'slide-out-left' : 'slide-out-right');
    setTimeout(() => old.classList.remove('slide-out-left', 'slide-out-right'), 420);
  }
  next.classList.remove('slide-out-left', 'slide-out-right');
  next.classList.add(direction > 0 ? 'slide-in-right' : 'slide-in-left');
  requestAnimationFrame(() => next.classList.add('active'));
  setTimeout(() => next.classList.remove('slide-in-right', 'slide-in-left'), 420);
  currentPage = index;
  updateNav();
}
function updateNav() {
  const all = [...document.querySelectorAll('.wizard-page')];
  document.querySelector('#backBtn').disabled = currentPage === 0;
  document.querySelector('#nextBtn').innerHTML = currentPage === all.length - 1 ? 'Build my plan <span>↗</span>' : 'Continue <span>→</span>';
  document.querySelector('#pageCount').textContent = `${currentPage + 1} / ${all.length}`;
  document.querySelector('#progressBar').style.width = `${((currentPage + 1) / all.length) * 100}%`;
  const labels = currentPage === 0 ? ['01 / EVENT BRIEF', 'Start with the essentials'] :
    currentPage === all.length - 1 ? ['FINAL STEP', 'Review your event brief'] : [`02 / DETAILS · ${currentPage}`, 'A few details to make the plan better'];
  document.querySelector('#stepKicker').textContent = labels[0];
  document.querySelector('#stepTitle').textContent = labels[1];
}
function validateBrief() {
  const fields = [...form.querySelectorAll('[data-page="brief"] input[required]')];
  for (const field of fields) {
    if (!field.value || (field.type === 'number' && Number(field.value) <= 0)) {
      field.focus(); field.reportValidity(); return false;
    }
  }
  return true;
}
function questionMarkup(q, index) {
  const type = q.type || 'text', saved = answers[q.key] || '';
  let control;
  if (type === 'select') control = `<select data-answer-key="${esc(q.key)}" ${q.required ? 'required' : ''}><option value="">Choose an answer</option>${(q.options || []).map(o => `<option value="${esc(o)}" ${saved === o ? 'selected' : ''}>${esc(o)}</option>`).join('')}</select>`;
  else if (type === 'textarea') control = `<textarea data-answer-key="${esc(q.key)}" rows="4" placeholder="${esc(q.placeholder)}">${esc(saved)}</textarea>`;
  else control = `<input data-answer-key="${esc(q.key)}" type="${['number','time'].includes(type) ? type : 'text'}" ${q.required ? 'required' : ''} placeholder="${esc(q.placeholder)}" value="${esc(saved)}">`;
  return `<span class="tag">QUESTION ${index+1} OF ${questions.length}</span><h3 class="question-title">${esc(q.question)}</h3><div class="question-control">${control}</div><p class="privacy">Skip anything you haven't decided yet. The agents will mark unknown details as assumptions.</p>`;
}
// ---- hard-coded intake questions (no model call, no tokens) ----
function presetQuestions(brief) {
  const loc = (brief.location || '').trim();
  return [
    {key:'start_time', question:'What time should the event start?', type:'time', placeholder:'e.g. 10:00', required:false, preset:true},
    {key:'duration_hours', question:'How many hours should the event last?', type:'number', placeholder:'e.g. 4', required:false, preset:true},
    {key:'venue_capacity', question:`What is the seating capacity of the venue${loc ? ` (${loc})` : ""}?`, type:'number', placeholder:'e.g. 200', required:false, preset:true},
    {key:'accessibility_needs', question:'Any accessibility needs, such as wheelchair access or step-free entry?', type:'text', placeholder:'e.g. Wheelchair ramp, step-free entry — or "None"', required:false, preset:true}
  ];
}
const sleep = ms => new Promise(r => setTimeout(r, ms));
let briefSig = '', agentAsked = false;
function addQuestionPage(q, i) {
  const page = document.createElement('div');
  page.className = 'wizard-page dynamic-page';
  page.dataset.page = 'question';
  page.innerHTML = questionMarkup(q, i);
  document.querySelector('[data-page="confirm"]').before(page);
}
function refreshQuestionTags() {
  document.querySelectorAll('.dynamic-page .tag').forEach((t, i) => t.textContent = `QUESTION ${i + 1} OF ${questions.length}`);
}
// Looks like the site is preparing questions; really it is instant and free.
async function getQuestions() {
  const brief = briefPayload(), sig = JSON.stringify(brief);
  if (sig === briefSig && questions.length) { await sleep(500); return; }   // unchanged brief: keep pages & answers
  await sleep(1100 + Math.random() * 600);
  const keep = answers;
  questions = presetQuestions(brief);
  answers = {}; questions.forEach(q => { if (keep[q.key]) answers[q.key] = keep[q.key]; });
  agentAsked = false; briefSig = sig;
  document.querySelectorAll('.dynamic-page').forEach(el => el.remove());
  questions.forEach((q, i) => addQuestionPage(q, i));
  document.querySelectorAll('.wizard-page').forEach(p => p.classList.remove('active','slide-out-left','slide-out-right'));
  document.querySelector('[data-page="brief"]').classList.add('active');
  updateNav();
}
// After the preset answers, the agent gets everything so far and may ask what it still needs.
async function askAgentForMore() {
  const r = await fetch('/api/clarify', {method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify({...briefPayload(), answers})});
  const data = await r.json();
  if (!r.ok) throw new Error(data.error || 'Could not fetch extra questions.');
  const have = new Set(questions.map(q => q.key));
  const extra = (data.questions || []).filter(q => !have.has(q.key));
  extra.forEach(q => { questions.push(q); addQuestionPage(q, questions.length - 1); });
  refreshQuestionTags();
  return extra.length;
}
function showReview() {
  const data = briefPayload();
  const pairs = [['Event',data.event_type],['Date',data.event_date],['Guests',data.guests],['Budget',money(data.budget)],['Location',data.location || 'Not specified']];
  Object.entries(answers).forEach(([k,v]) => { if (v) pairs.push([k.replaceAll('_',' '),v]); });
  document.querySelector('#briefReview').innerHTML = pairs.map(([k,v]) => `<div><small>${esc(k)}</small><b>${esc(v)}</b></div>`).join('');
}
async function buildPlan() {
  errorBox.classList.add('hidden'); results.classList.add('hidden'); loading.classList.remove('hidden');
  const btn = document.querySelector('#nextBtn'); btn.disabled = true;
  let stage = 0;
  document.querySelector('#loadingTitle').textContent = stages[0][0];
  document.querySelector('#loadingText').textContent = stages[0][1];
  setAgentStage(0);
  const ticker = setInterval(() => { stage = Math.min(stage + 1, stages.length - 1); document.querySelector('#loadingTitle').textContent = stages[stage][0]; document.querySelector('#loadingText').textContent = stages[stage][1]; setAgentStage(stage); }, 8500);
  try {
    const payload = {...briefPayload(), answers};
    const r = await fetch('/api/plan', {method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify(payload)});
    const data = await r.json(); if (!r.ok) throw new Error(data.error || 'Request failed');
    planData = data; setAgentStage(99); render(data); results.classList.remove('hidden'); results.scrollIntoView({behavior:'smooth'}); confetti();
  } catch (err) { errorBox.textContent = err.message; errorBox.classList.remove('hidden'); }
  finally { clearInterval(ticker); loading.classList.add('hidden'); btn.disabled = false; }
}
document.querySelector('#nextBtn').addEventListener('click', async () => {
  const all = [...document.querySelectorAll('.wizard-page')];
  if (currentPage === 0) {
    if (!validateBrief()) return;
    const btn = document.querySelector('#nextBtn'); btn.disabled = true; btn.textContent = 'Preparing questions…';
    try { await getQuestions(); }
    catch (err) { errorBox.textContent = err.message; errorBox.classList.remove('hidden'); return; }
    finally { btn.disabled = false; btn.innerHTML = 'Continue <span>→</span>'; }
    showPage(1, 1);
    return;
  }
  if (currentPage < document.querySelectorAll('.wizard-page').length - 1) {
    const active = document.querySelector('.wizard-page.active');
    const input = active?.querySelector('[data-answer-key]');
    if (input) {
      const key = input.dataset.answerKey;
      const q = questions.find(x => x.key === key);
      if (q?.required && !input.value.trim()) { input.focus(); input.reportValidity(); return; }
      answers[key] = input.value.trim();
    }
    // last hard-coded question answered -> hand everything to the agent once
    const lastPreset = questions.filter(q => q.preset).length;
    if (!agentAsked && currentPage === lastPreset) {
      const btn = document.querySelector('#nextBtn'); btn.disabled = true; btn.textContent = 'Checking details…';
      errorBox.classList.add('hidden');
      try { await askAgentForMore(); }
      catch (err) { errorBox.textContent = 'Could not get extra questions from the agent (' + err.message + ') — continuing without them.'; errorBox.classList.remove('hidden'); }
      finally { agentAsked = true; btn.disabled = false; updateNav(); }
    }
    showPage(currentPage + 1, 1);
    if (currentPage === document.querySelectorAll('.wizard-page').length - 1) showReview();
  } else {
    buildPlan();
  }
});
document.querySelector('#backBtn').addEventListener('click', () => {
  if (currentPage > 0) showPage(currentPage - 1, -1);
});
function render(d) {
  const p=d.plan||{}, rev=d.review||{}, ev=d.event||{};
  document.querySelector('#resultTitle').textContent=ev.event_type+' plan';
  const risk=String(rev.risk_level||'').toLowerCase(), riskCls=['low','medium','high'].includes(risk)?risk:'na';
  document.querySelector('#status').innerHTML=`<span class="badge ${rev.approved?'ok':'warn'}">${rev.approved?'Review approved':'Needs attention'}</span><span class="badge ${riskCls}">Risk: ${esc(rev.risk_level||'Not rated')}</span> ${d.revised?'Workhorse revised the plan after review.':'No revision cycle was needed.'}`;
  document.querySelector('#summary').innerHTML=`<div class="metric"><small>GUESTS</small><b>${Number(ev.guests).toLocaleString('en-IN')}</b></div><div class="metric"><small>TOTAL BUDGET</small><b>${money(ev.budget)}</b></div><div class="metric"><small>ALLOCATED</small><b>${money(d.budget_total)}</b></div>`;
  document.querySelector('#schedule').innerHTML=timelineHtml(p.schedule);
  document.querySelector('#budget').innerHTML=listEntries(p.budget,x=>`<div class="entry"><span class="money">${money(x.amount)}</span><b>${esc(x.item)}</b><small>${esc(x.reason||'')}</small></div>`);
  document.querySelector('#budgetTotal').textContent='Allocated: '+money(d.budget_total);
  drawDonut(p.budget, ev.budget);
  document.querySelector('#budgetChecks').innerHTML=(d.local_checks||[]).map(x=>`<p class="privacy">${esc(x)}</p>`).join('');
  document.querySelector('#checklist').innerHTML=listEntries(p.checklist,x=>`<label class="check"><input type="checkbox" data-task="${esc(x.task)}"><span><b>${esc(x.task)}</b><small>${esc(x.when||'')} · ${esc(x.priority||'normal')} priority</small></span></label>`);
  wireChecklist(d);
  document.querySelector('#tasks').innerHTML=listEntries((d.mastermind||{}).tasks,x=>`<div class="entry"><b>${esc(x.id||'Task')} · ${esc(x.task)}</b><small>Owner: ${esc(x.owner||'TBD')} · Dependency: ${esc(x.dependency||'None')}</small></div>`);
  document.querySelector('#review').innerHTML=`<p class="tag">Issues</p>${listEntries(rev.issues,x=>`<div class="entry">${esc(x)}</div>`)}<p class="tag">Recommendations</p>${listEntries(rev.recommendations,x=>`<div class="entry">${esc(x)}</div>`)}`;
  document.querySelector('#assumptions').innerHTML=listEntries(p.assumptions,x=>`<div class="entry">${esc(x)}</div>`);
}
function reportMarkdown(d) {
  const p=d.plan||{}, e=d.event||{}, r=d.review||{};
  const lines=[`# ${e.event_type || 'Event'} plan`,'',`- **Date:** ${e.event_date || 'TBD'}`,`- **Guests:** ${e.guests ?? 'TBD'}`,`- **Budget:** ${money(e.budget)}`,`- **Location:** ${e.location || 'Not specified'}`,'',`## Event summary`,p.event_summary || 'Not provided','','## Schedule'];
  (p.schedule||[]).forEach(x=>lines.push(`- **${x.time||'Time TBD'} — ${x.activity||'Activity'}** (${x.duration||'Duration TBD'}): ${x.notes||''}`));
  lines.push('','## Budget'); (p.budget||[]).forEach(x=>lines.push(`- **${x.item||'Item'}:** ${money(x.amount)} — ${x.reason||''}`));
  lines.push('',`**Allocated total:** ${money(d.budget_total)}`,'','## Action checklist'); (p.checklist||[]).forEach(x=>lines.push(`- [ ] ${x.task} — ${x.when||''} (${x.priority||'normal'} priority)`));
  lines.push('','## Task breakdown'); ((d.mastermind||{}).tasks||[]).forEach(x=>lines.push(`- ${x.id||'Task'}: ${x.task} | Owner: ${x.owner||'TBD'} | Dependency: ${x.dependency||'None'}`));
  lines.push('','## Review',`- **Approved:** ${r.approved ? 'Yes' : 'Needs attention'}`,`- **Risk:** ${r.risk_level||'Not rated'}`,'','### Issues'); (r.issues||[]).forEach(x=>lines.push(`- ${x}`));
  lines.push('','### Recommendations'); (r.recommendations||[]).forEach(x=>lines.push(`- ${x}`));
  lines.push('','## Assumptions'); (p.assumptions||[]).forEach(x=>lines.push(`- ${x}`));
  lines.push('','---','AI-generated estimates; independently verify suppliers, prices, availability and venue requirements.');
  return lines.join('\n');
}
function downloadFile(name, content, type) {
  const blob = new Blob([content], {type}); const url = URL.createObjectURL(blob);
  const a = document.createElement('a'); a.href=url; a.download=name; a.click(); URL.revokeObjectURL(url);
}
document.querySelector('#exportBtn').addEventListener('click', () => {
  if (!planData) return;
  const format = document.querySelector('#exportFormat').value;
  const md = reportMarkdown(planData);
  const safeName = (planData.event?.event_type || 'event-plan').toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'') || 'event-plan';
  if (format === 'md') downloadFile(`${safeName}.md`, md, 'text/markdown;charset=utf-8');
  else if (format === 'html' || format === 'doc') {
    const html = `<!doctype html><html><head><meta charset="utf-8"><title>Event plan</title><style>body{font:15px Arial;max-width:850px;margin:40px auto;line-height:1.6;color:#222}h1,h2{color:#26351d}li{margin:6px 0}</style></head><body><pre style="white-space:pre-wrap;font:inherit">${esc(md)}</pre></body></html>`;
    downloadFile(`${safeName}.${format}`, html, format === 'doc' ? 'application/msword' : 'text/html;charset=utf-8');
  } else if (format === 'pdf') {
    const w = window.open('', '_blank');
    if (!w) { alert('Allow pop-ups to create the PDF print view.'); return; }
    w.document.write(`<!doctype html><html><head><meta charset="utf-8"><title>Event plan</title><style>body{font:14px Arial;max-width:850px;margin:35px auto;line-height:1.55;color:#222}h1,h2{color:#26351d}pre{white-space:pre-wrap;font:inherit}@media print{body{margin:15mm}}</style></head><body><pre>${esc(md)}</pre><script>window.onload=()=>window.print()<\/script></body></html>`);
    w.document.close();
  }
});
const themeToggle = document.querySelector('#themeToggle');
function setTheme(theme) {
  document.documentElement.classList.add('theme-changing');
  document.documentElement.dataset.theme = theme;
  document.querySelector('#themeIcon').textContent = theme === 'dark' ? '☼' : '☾';
  themeToggle.setAttribute('aria-label', theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode');
  setTimeout(() => document.documentElement.classList.remove('theme-changing'), 650);
}
themeToggle.addEventListener('click', () => setTheme(document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark'));
document.querySelector('#exportFormat').addEventListener('change', e => { document.querySelector('#exportBtn').textContent = e.target.value === 'pdf' ? 'Create PDF ↗' : 'Export ↗'; });
updateNav();

// ---- live event brief (right-hand panel) ----
const liveState = {};
function renderLiveBrief() {
  const d = briefPayload();
  const core = [
    ['Event', d.event_type, 'event_type'], ['Date', d.event_date, 'event_date'],
    ['Guests', d.guests ? Number(d.guests).toLocaleString('en-IN') : '', 'guests'],
    ['Budget', Number(d.budget) > 0 ? money(d.budget) : '', 'budget'],
    ['Location', d.location, 'location'], ['Notes', (d.notes || '').trim(), 'notes', true]
  ];
  const extra = [...document.querySelectorAll('[data-answer-key]')].map(el => {
    const key = el.dataset.answerKey;
    return [key.replaceAll('_', ' '), el.value.trim(), 'a_' + key, el.tagName === 'TEXTAREA'];
  }).filter(x => x[1]);
  const all = [...core, ...extra];
  const host = document.querySelector('#liveBrief');
  host.innerHTML = all.map(([k, v, id, wide]) =>
    `<div data-id="${esc(id)}" class="${v ? '' : 'empty'} ${wide ? 'wide' : ''}"><small>${esc(k)}</small><b>${v ? esc(v) : '—'}</b></div>`).join('');
  all.forEach(([k, v, id]) => {
    if (v && liveState[id] !== v) host.querySelector(`[data-id="${CSS.escape(id)}"]`)?.classList.add('pop');
    liveState[id] = v;
  });
  const filled = all.filter(x => x[1]).length;
  document.querySelector('#liveHint').textContent = filled ? `${filled} detail${filled > 1 ? 's' : ''} captured so far.` : 'Details appear here as you fill them in.';
}
form.addEventListener('input', renderLiveBrief);
form.addEventListener('change', renderLiveBrief);
// re-render when follow-up question pages are added/removed
new MutationObserver(renderLiveBrief).observe(form, {childList: true});
renderLiveBrief();

// ================= v3 features =================
// ---- accent picker
const ACCENTS = [['Lime','#9dd42e'],['Neon','#39ff14'],['Mint','#3ef0a0'],['Cyan','#22d3ee'],['Violet','#a78bfa'],['Amber','#ffb020'],['Coral','#ff6b6b'],['Pink','#ff5fa2']];
function applyAccent(hex, save = true) {
  document.documentElement.style.setProperty('--accent-base', hex);
  document.querySelectorAll('.swatch').forEach(b => b.setAttribute('aria-checked', String(b.dataset.c === hex)));
  if (save) try { localStorage.setItem('trio:accent', hex); } catch (e) {}
}
(function initAccent() {
  const host = document.querySelector('#accentPicker');
  host.innerHTML = ACCENTS.map(([n, c]) => `<button type="button" class="swatch" role="radio" aria-checked="false" data-c="${c}" title="${n}" aria-label="${n} accent" style="background:${c};--c:${c}"></button>`).join('');
  host.addEventListener('click', e => { const b = e.target.closest('.swatch'); if (b) applyAccent(b.dataset.c); });
  let saved = null; try { saved = localStorage.getItem('trio:accent'); } catch (e) {}
  applyAccent(ACCENTS.some(a => a[1] === saved) ? saved : ACCENTS[0][1], false);
})();

// ---- quick-pick chips
function setField(name, value) {
  const el = form.elements[name]; el.value = value;
  el.dispatchEvent(new Event('input', {bubbles: true}));
  markChips();
}
function markChips() {
  document.querySelectorAll('#typeChips .chip').forEach(c => c.classList.toggle('on', c.dataset.v.toLowerCase() === form.elements.event_type.value.trim().toLowerCase()));
  document.querySelectorAll('#budgetChips .chip').forEach(c => c.classList.toggle('on', c.dataset.v === String(form.elements.budget.value)));
}
document.querySelector('#typeChips').innerHTML = ['Birthday party','College fest','Workshop','Wedding','Corporate meetup','Hackathon'].map(t => `<button type="button" class="chip" data-v="${t}">${t}</button>`).join('');
document.querySelector('#budgetChips').innerHTML = [[10000,'₹10k'],[25000,'₹25k'],[50000,'₹50k'],[100000,'₹1L'],[250000,'₹2.5L']].map(([v,l]) => `<button type="button" class="chip" data-v="${v}">${l}</button>`).join('');
document.querySelector('#typeChips').addEventListener('click', e => { const c = e.target.closest('.chip'); if (c) setField('event_type', c.dataset.v); });
document.querySelector('#budgetChips').addEventListener('click', e => { const c = e.target.closest('.chip'); if (c) setField('budget', c.dataset.v); });
form.addEventListener('input', markChips);

// ---- agent activity cards
const AGENT_STATES = [['a','p','p'],['d','a','p'],['d','d','a'],['d','a','d'],['d','d','a']];
function setAgentStage(stage) {
  const states = stage >= 99 ? ['d','d','d'] : AGENT_STATES[Math.min(stage, AGENT_STATES.length - 1)];
  document.querySelectorAll('#agentSteps .astep').forEach((el, i) => {
    el.classList.toggle('active', states[i] === 'a'); el.classList.toggle('done', states[i] === 'd');
    el.querySelector('.astate').textContent = states[i] === 'a' ? 'WORKING…' : states[i] === 'd' ? '✓ DONE' : 'WAITING';
  });
}

// ---- visual timeline with overlap detection
function parseTimes(str) {
  const out = []; const re = /(\d{1,2})(?::(\d{2}))?\s*([ap]\.?m\.?)?/gi; let m;
  while ((m = re.exec(String(str || '')))) {
    let h = +m[1], min = +(m[2] || 0); const ap = (m[3] || '').toLowerCase();
    if (h > 24 || min > 59 || (!m[2] && !ap)) continue;
    if (ap.startsWith('p') && h < 12) h += 12; if (ap.startsWith('a') && h === 12) h = 0;
    out.push(h * 60 + min);
  }
  return out;
}
function parseDuration(str) {
  const s = String(str || '').toLowerCase(); let t = 0, hit = false, m;
  if ((m = s.match(/(\d+(?:\.\d+)?)\s*(?:h|hr|hrs|hour|hours)/))) { t += +m[1] * 60; hit = true; }
  if ((m = s.match(/(\d+)\s*(?:m|min|mins|minute|minutes)\b/))) { t += +m[1]; hit = true; }
  return hit ? t : null;
}
function timelineHtml(items) {
  items = items || [];
  if (!items.length) return '<p class="privacy">No items returned.</p>';
  const spans = items.map(x => {
    const t = parseTimes(x.time); if (!t.length) return null;
    const end = t.length > 1 ? t[1] : (parseDuration(x.duration) != null ? t[0] + parseDuration(x.duration) : null);
    return {s: t[0], e: end};
  });
  return items.map((x, i) => {
    const cur = spans[i], prev = spans[i - 1];
    const overlap = cur && prev && prev.e != null && prev.e > cur.s && prev.s <= cur.s;
    return `<div class="tl ${overlap ? 'warn' : ''}"><div class="t">${esc(x.time || 'Time TBD')}${x.duration ? `<span class="dur">${esc(x.duration)}</span>` : ''}</div><b>${esc(x.activity || 'Activity')}</b>${x.notes ? `<small>${esc(x.notes)}</small>` : ''}${overlap ? '<div class="overlap">⚠ Overlaps with the previous item</div>' : ''}</div>`;
  }).join('');
}

// ---- budget donut
const DONUT_COLORS = ['var(--accent-base)','#5ea8ff','#ffb58b','#c28bff','#ff7aa8','#4fe0c0','#e8c86b','#8aa0b8'];
function drawDonut(items, budget) {
  const host = document.querySelector('#budgetChart');
  const rows = (items || []).map(x => ({n: x.item || 'Item', v: Math.max(0, Number(x.amount) || 0)})).filter(x => x.v > 0);
  const total = rows.reduce((a, x) => a + x.v, 0), cap = Number(budget) || total;
  if (!rows.length) { host.innerHTML = ''; return; }
  const denom = Math.max(total, cap), left = Math.max(0, cap - total), over = total > cap;
  const R = 52, C = 2 * Math.PI * R; let off = 0;
  const segs = rows.map((r, i) => ({...r, color: DONUT_COLORS[i % DONUT_COLORS.length]}));
  if (left > 0) segs.push({n: 'Unallocated', v: left, color: 'var(--line)'});
  const circles = segs.map(sg => { const len = sg.v / denom * C; const c = `<circle cx="65" cy="65" r="${R}" stroke="${sg.color}" stroke-dasharray="0 ${C}" stroke-dashoffset="${-off}" data-len="${len}" data-c="${C}"/>`; off += len; return c; }).join('');
  host.innerHTML = `<div class="donut"><svg viewBox="0 0 130 130"><circle class="ring-bg" cx="65" cy="65" r="${R}"/>${circles}</svg><div class="donut-center"><b>${Math.round(total / cap * 100)}%</b><small>${over ? 'OVER BUDGET' : 'ALLOCATED'}</small></div></div>
    <div class="legend">${segs.map(sg => `<div><i style="background:${sg.color}"></i>${esc(sg.n)}<span>${Math.round(sg.v / denom * 100)}%</span></div>`).join('')}</div>`;
  requestAnimationFrame(() => requestAnimationFrame(() => host.querySelectorAll('circle[data-len]').forEach(c => c.setAttribute('stroke-dasharray', `${c.dataset.len} ${c.dataset.c - c.dataset.len}`))));
}

// ---- checklist progress (saved per event in localStorage)
function wireChecklist(d) {
  const ev = d.event || {}, key = 'trio:checks:' + [ev.event_type, ev.event_date].join('|');
  let saved = {}; try { saved = JSON.parse(localStorage.getItem(key) || '{}'); } catch (e) {}
  const boxes = [...document.querySelectorAll('#checklist input[type=checkbox]')];
  const bar = document.querySelector('#checkProgress');
  function update(persist) {
    const done = boxes.filter(b => b.checked).length;
    boxes.forEach(b => b.closest('.check').classList.toggle('done', b.checked));
    bar.innerHTML = boxes.length ? `<span>${done}/${boxes.length} done</span><div class="bar"><i style="width:${done / boxes.length * 100}%"></i></div>` : '';
    if (persist) { const o = {}; boxes.forEach(b => { if (b.checked) o[b.dataset.task] = 1; }); try { localStorage.setItem(key, JSON.stringify(o)); } catch (e) {} }
  }
  boxes.forEach(b => { b.checked = !!saved[b.dataset.task]; b.addEventListener('change', () => update(true)); });
  update(false);
}

// ---- confetti (respects reduced motion)
function confetti() {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const cv = document.createElement('canvas'); cv.id = 'confetti'; cv.width = innerWidth; cv.height = innerHeight; document.body.appendChild(cv);
  const ctx = cv.getContext('2d'), base = getComputedStyle(document.documentElement).getPropertyValue('--accent-base').trim() || '#9dd42e';
  const cols = [base, '#ffffff', '#5ea8ff', '#ffb58b'];
  const ps = Array.from({length: 90}, () => ({x: innerWidth / 2, y: innerHeight * .35, vx: (Math.random() - .5) * 14, vy: -Math.random() * 12 - 3, s: Math.random() * 6 + 3, c: cols[Math.random() * cols.length | 0], r: Math.random() * 6}));
  let f = 0;
  (function tick() {
    ctx.clearRect(0, 0, cv.width, cv.height);
    ps.forEach(p => { p.vy += .35; p.x += p.vx; p.y += p.vy; p.r += .2; ctx.fillStyle = p.c; ctx.globalAlpha = Math.max(0, 1 - f / 110); ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.r); ctx.fillRect(-p.s / 2, -p.s / 4, p.s, p.s / 2); ctx.restore(); });
    if (++f < 110) requestAnimationFrame(tick); else cv.remove();
  })();
}

// ---- copy / edit buttons
document.querySelector('#copyBtn').addEventListener('click', async e => {
  if (!planData) return; const b = e.currentTarget, t = b.textContent;
  try { await navigator.clipboard.writeText(reportMarkdown(planData)); b.textContent = 'Copied ✓'; } catch (err) { b.textContent = 'Copy failed'; }
  setTimeout(() => b.textContent = t, 1600);
});
document.querySelector('#editBtn').addEventListener('click', () => {
  showPage(0, -1); document.querySelector('.wizard-panel').scrollIntoView({behavior: 'smooth'});
});

// ---- keyboard: Enter = continue, Esc = back
document.addEventListener('keydown', e => {
  if (e.target.closest('#accentPicker, #exportFormat, .export-actions')) return;
  const nb = document.querySelector('#nextBtn');
  if (e.key === 'Enter' && !e.shiftKey && !e.isComposing && e.target.tagName !== 'BUTTON') {
    if (e.target.tagName === 'TEXTAREA' && !(e.ctrlKey || e.metaKey)) return;
    if (!nb.disabled && e.target.closest('#eventForm')) { e.preventDefault(); nb.click(); }
  } else if (e.key === 'Escape') {
    const bb = document.querySelector('#backBtn'); if (!bb.disabled) bb.click();
  }
});
