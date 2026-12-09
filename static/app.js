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
function renderQuestion(q, index) {
  const host = document.querySelector('#questionHost');
  const type = q.type || 'text';
  const saved = answers[q.key] || '';
  let control = '';
  if (type === 'select') {
    control = `<select id="dynamicAnswer" ${q.required ? 'required' : ''}><option value="">Choose an answer</option>${(q.options || []).map(o => `<option ${saved === o ? 'selected' : ''} value="${esc(o)}">${esc(o)}</option>`).join('')}</select>`;
  } else if (type === 'textarea') {
    control = `<textarea id="dynamicAnswer" rows="4" placeholder="${esc(q.placeholder)}">${esc(saved)}</textarea>`;
  } else {
    const inputType = ['number','time'].includes(type) ? type : 'text';
    control = `<input id="dynamicAnswer" type="${inputType}" ${q.required ? 'required' : ''} placeholder="${esc(q.placeholder)}" value="${esc(saved)}">`;
  }
  host.innerHTML = `<span class="tag">QUESTION ${index + 1} OF ${questions.length}</span><h3 class="question-title">${esc(q.question)}</h3><div class="question-control">${control}</div>`;
}
function saveCurrentAnswer() {
  const q = questions[currentPage - 1];
  const input = document.querySelector('#dynamicAnswer');
  if (!q || !input) return true;
  if (q.required && !input.value.trim()) { input.focus(); input.reportValidity(); return false; }
  answers[q.key] = input.value.trim();
  return true;
}
function addQuestionPages() {
  document.querySelectorAll('.dynamic-page').forEach(el => el.remove());
  const confirm = document.querySelector('[data-page="confirm"]');
  questions.forEach((q, i) => {
    const page = document.createElement('div');
    page.className = 'wizard-page dynamic-page';
    page.dataset.page = 'question';
    page.innerHTML = '<div id="questionHost"></div>';
    page.querySelector('#questionHost').id = `questionHost-${i}`;
    page.querySelector(`#questionHost-${i}`).innerHTML = questionMarkup(q, i);
    confirm.before(page);
  });
  updateNav();
}
function questionMarkup(q, index) {
  const type = q.type || 'text', saved = answers[q.key] || '';
  let control;
  if (type === 'select') control = `<select data-answer-key="${esc(q.key)}" ${q.required ? 'required' : ''}><option value="">Choose an answer</option>${(q.options || []).map(o => `<option value="${esc(o)}" ${saved === o ? 'selected' : ''}>${esc(o)}</option>`).join('')}</select>`;
  else if (type === 'textarea') control = `<textarea data-answer-key="${esc(q.key)}" rows="4" placeholder="${esc(q.placeholder)}">${esc(saved)}</textarea>`;
  else control = `<input data-answer-key="${esc(q.key)}" type="${['number','time'].includes(type) ? type : 'text'}" ${q.required ? 'required' : ''} placeholder="${esc(q.placeholder)}" value="${esc(saved)}">`;
  return `<span class="tag">QUESTION ${index+1} OF ${questions.length}</span><h3 class="question-title">${esc(q.question)}</h3><div class="question-control">${control}</div><p class="privacy">Skip anything you haven't decided yet. The agents will mark unknown details as assumptions.</p>`;
}
async function getQuestions() {
  const r = await fetch('/api/clarify', {method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify(briefPayload())});
  const data = await r.json();
  if (!r.ok) throw new Error(data.error || 'Could not prepare follow-up questions.');
  questions = data.questions || [];
  answers = {};
  document.querySelectorAll('.dynamic-page').forEach(el => el.remove());
  const confirm = document.querySelector('[data-page="confirm"]');
  questions.forEach((q, i) => {
    const page = document.createElement('div');
    page.className = 'wizard-page dynamic-page';
    page.dataset.page = 'question';
    page.innerHTML = questionMarkup(q, i);
    confirm.before(page);
  });
  const brief = document.querySelector('[data-page="brief"]');
  brief.classList.remove('active');
  document.querySelectorAll('.wizard-page').forEach(p => p.classList.remove('active','slide-out-left','slide-out-right'));
  brief.classList.add('active');
  updateNav();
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
  const ticker = setInterval(() => { stage = Math.min(stage + 1, stages.length - 1); document.querySelector('#loadingTitle').textContent = stages[stage][0]; document.querySelector('#loadingText').textContent = stages[stage][1]; }, 8500);
  try {
    const payload = {...briefPayload(), answers};
    const r = await fetch('/api/plan', {method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify(payload)});
    const data = await r.json(); if (!r.ok) throw new Error(data.error || 'Request failed');
    planData = data; render(data); results.classList.remove('hidden'); results.scrollIntoView({behavior:'smooth'});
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
    const firstQuestion = questions.length ? 1 : all.length - 1;
    if (questions.length) showPage(firstQuestion, 1);
    else { showReview(); showPage(document.querySelectorAll('.wizard-page').length - 1, 1); }
    return;
  }
  if (currentPage < document.querySelectorAll('.wizard-page').length - 1) {
    const active = document.querySelector('.wizard-page.active');
    const input = active?.querySelector('[data-answer-key]');
    if (input) {
      const q = questions[currentPage - 1];
      if (q?.required && !input.value.trim()) { input.focus(); input.reportValidity(); return; }
      answers[q.key] = input.value.trim();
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
  document.querySelector('#status').innerHTML=`<b>${rev.approved?'Review approved':'Review needs attention'}</b> · Risk: ${esc(rev.risk_level||'Not rated')} · ${d.revised?'Workhorse revised the plan after review.':'No revision cycle was needed.'}`;
  document.querySelector('#summary').innerHTML=`<div class="metric"><small>GUESTS</small><b>${Number(ev.guests).toLocaleString('en-IN')}</b></div><div class="metric"><small>TOTAL BUDGET</small><b>${money(ev.budget)}</b></div><div class="metric"><small>ALLOCATED</small><b>${money(d.budget_total)}</b></div>`;
  document.querySelector('#schedule').innerHTML=listEntries(p.schedule,x=>`<div class="entry"><b>${esc(x.time||'Time TBD')} · ${esc(x.activity||'Activity')}</b><small>${esc(x.duration||'')} ${x.notes?'— '+esc(x.notes):''}</small></div>`);
  document.querySelector('#budget').innerHTML=listEntries(p.budget,x=>`<div class="entry"><span class="money">${money(x.amount)}</span><b>${esc(x.item)}</b><small>${esc(x.reason||'')}</small></div>`);
  document.querySelector('#budgetTotal').textContent='Allocated: '+money(d.budget_total);
  document.querySelector('#budgetChecks').innerHTML=(d.local_checks||[]).map(x=>`<p class="privacy">${esc(x)}</p>`).join('');
  document.querySelector('#checklist').innerHTML=listEntries(p.checklist,x=>`<label class="check"><input type="checkbox"><span><b>${esc(x.task)}</b><small>${esc(x.when||'')} · ${esc(x.priority||'normal')} priority</small></span></label>`);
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
