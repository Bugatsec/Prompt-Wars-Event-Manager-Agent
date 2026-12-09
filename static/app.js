const form = document.querySelector('#eventForm');
const loading = document.querySelector('#loading');
const errorBox = document.querySelector('#error');
const results = document.querySelector('#results');
const pages = [];
let currentPage = 0, questions = [], answers = {};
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
    planData = data; shareState = null; setAgentStage(99); render(data); results.classList.remove('hidden'); results.scrollIntoView({behavior:'smooth'}); confetti();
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
    if (!shareModal.classList.contains('hidden')) { shareModal.classList.add('hidden'); return; }
    const bb = document.querySelector('#backBtn'); if (!bb.disabled) bb.click();
  }
});

// ---- share button -> modal
let shareState = null;
const shareModal = document.querySelector('#shareModal');
async function openShare() {
  if (!planData) return;
  shareModal.classList.remove('hidden');
  const host = document.querySelector('#sharePanel');
  if (!shareState) {
    host.innerHTML = '<p class="privacy">Creating link…</p>';
    try {
      const r = await fetch('/api/share', {method:'POST', headers:{'Content-Type':'application/json'}, body: JSON.stringify({data: planData})});
      const d = await r.json(); if (!r.ok) throw new Error(d.error || 'Could not create share link');
      shareState = d;
    } catch (err) { host.innerHTML = `<div class="error" style="margin:0">${esc(err.message)}</div>`; return; }
  }
  renderSharePanel(host, shareState, {onStop: () => { shareState = null; shareModal.classList.add('hidden'); }});
}
document.querySelector('#shareBtn').addEventListener('click', openShare);
document.querySelector('#shareClose').addEventListener('click', () => shareModal.classList.add('hidden'));
shareModal.addEventListener('click', e => { if (e.target === shareModal) shareModal.classList.add('hidden'); });
