let planData = null;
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
  const hook = window.CHECK_HOOK;   // set on shared pages: server-side state, read-only for viewers
  let saved = {}; try { saved = hook ? (hook.load() || {}) : JSON.parse(localStorage.getItem(key) || '{}'); } catch (e) {}
  const boxes = [...document.querySelectorAll('#checklist input[type=checkbox]')];
  const bar = document.querySelector('#checkProgress');
  function update(persist) {
    const done = boxes.filter(b => b.checked).length;
    boxes.forEach(b => b.closest('.check').classList.toggle('done', b.checked));
    bar.innerHTML = boxes.length ? `<span>${done}/${boxes.length} done</span><div class="bar"><i style="width:${done / boxes.length * 100}%"></i></div>` : '';
    if (persist) { const o = {}; boxes.forEach(b => { if (b.checked) o[b.dataset.task] = 1; });
      if (hook) hook.save(o); else try { localStorage.setItem(key, JSON.stringify(o)); } catch (e) {} }
  }
  boxes.forEach(b => { b.checked = !!saved[b.dataset.task]; b.disabled = !!(hook && hook.readonly); b.addEventListener('change', () => update(true)); });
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

// ================= sharing UI (used by the main page modal and the share page) =================
const shareUrl = t => `${location.origin}/share/${t}`;
async function shareApi(token, path, method, body) {
  const r = await fetch(`/api/share/${token}${path}`, {method, headers:{'Content-Type':'application/json'}, body: body ? JSON.stringify(body) : undefined});
  const data = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(data.error || 'Request failed');
  return data;
}
async function copyText(text, btn) {
  const t = btn.textContent;
  try { await navigator.clipboard.writeText(text); btn.textContent = 'Copied ✓'; }
  catch (e) { const i = btn.closest('.link-row').querySelector('input'); i.select(); btn.textContent = 'Press Ctrl+C'; }
  setTimeout(() => btn.textContent = t, 1500);
}
// st = {read_token, write_token, public}; cb = {onRotate(newState), onStop()}
function renderSharePanel(host, st, cb = {}) {
  const pub = !!st.public;
  host.innerHTML = `
    <div class="perm">
      <div class="perm-head"><b>Write access</b><span class="badge ok">view + edit brief</span></div>
      <p class="privacy">Anyone with this link can see the plan <b>and edit the brief</b>, then regenerate it. Share it only with people you trust.</p>
      <div class="link-row"><input readonly value="${esc(shareUrl(st.write_token))}"><button type="button" class="secondary" data-copy="write">Copy</button></div>
    </div>
    <div class="perm">
      <div class="perm-head"><b>Read access</b><span class="badge na">view + export only</span>
        <label class="switch"><input type="checkbox" id="pubToggle" ${pub ? 'checked' : ''}><i></i><span>Make public</span></label></div>
      <p class="privacy" id="pubHelp">${pub ? 'Public: anyone with this link can view and export the plan. They cannot edit anything.' : 'Not public yet. Turn on <b>Make public</b> to let anyone with the link view and export the plan (no editing).'}</p>
      <div class="link-row ${pub ? '' : 'off'}"><input readonly value="${esc(shareUrl(st.read_token))}"><button type="button" class="secondary" data-copy="read" ${pub ? '' : 'disabled'}>Copy</button></div>
    </div>
    <div class="share-actions"><button type="button" class="secondary" id="rotateBtn">↻ Reset links</button><button type="button" class="secondary danger" id="stopBtn">Stop sharing</button><span class="privacy" id="shareMsg"></span></div>`;
  const msg = t => host.querySelector('#shareMsg').textContent = t || '';
  host.querySelectorAll('[data-copy]').forEach(b => b.onclick = () => copyText(shareUrl(b.dataset.copy === 'write' ? st.write_token : st.read_token), b));
  host.querySelector('#pubToggle').onchange = async e => {
    try { const r = await shareApi(st.write_token, '/public', 'PUT', {public: e.target.checked}); st.public = r.public; renderSharePanel(host, st, cb); }
    catch (err) { e.target.checked = !e.target.checked; msg(err.message); }
  };
  host.querySelector('#rotateBtn').onclick = async () => {
    if (!confirm('Reset both links? The current links will stop working.')) return;
    try { const r = await shareApi(st.write_token, '/rotate', 'POST'); Object.assign(st, r); renderSharePanel(host, st, cb); cb.onRotate && cb.onRotate(st); }
    catch (err) { msg(err.message); }
  };
  host.querySelector('#stopBtn').onclick = async () => {
    if (!confirm('Stop sharing? Both links will stop working permanently.')) return;
    try { await shareApi(st.write_token, '', 'DELETE'); cb.onStop && cb.onStop(); } catch (err) { msg(err.message); }
  };
}
