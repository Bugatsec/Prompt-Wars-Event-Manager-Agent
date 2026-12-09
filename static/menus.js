// Header dropdowns (Export, Share), toast, plan reports and the Ask/Update drawer.
// Loaded after common.js on the plan page and the shared-plan page.
const $ = (sel, root = document) => root.querySelector(sel);
const lsGet = k => { try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch (e) { return null; } };
const lsSet = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} };
const lsDel = k => { try { localStorage.removeItem(k); } catch (e) {} };

// ---------------------------------------------------------------- toast + clipboard
let toastTimer;
function toast(msg) {
  const t = $('#toast'); if (!t) return;
  t.textContent = msg; t.classList.add('show');
  clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.remove('show'), 2200);
}
async function copyToClipboard(text) {
  try { await navigator.clipboard.writeText(text); return true; } catch (e) {}
  try {
    const ta = document.createElement('textarea'); ta.value = text; ta.style.cssText = 'position:fixed;opacity:0';
    document.body.appendChild(ta); ta.select(); const ok = document.execCommand('copy'); ta.remove(); return ok;
  } catch (e) { return false; }
}

// ---------------------------------------------------------------- dropdown plumbing
function closeMenus(except) {
  document.querySelectorAll('.menu-wrap').forEach(w => {
    const m = w.querySelector('.menu'); if (!m || m === except) return;
    m.classList.add('hidden'); w.querySelector('.hbtn')?.setAttribute('aria-expanded', 'false');
  });
}
function wireMenu(btn, menu, onOpen) {
  btn.addEventListener('click', e => {
    e.stopPropagation();
    const open = menu.classList.contains('hidden');
    closeMenus(open ? menu : null);
    menu.classList.toggle('hidden', !open);
    btn.setAttribute('aria-expanded', String(open));
    if (open && onOpen) onOpen();
  });
  menu.addEventListener('click', e => e.stopPropagation());
}
document.addEventListener('click', () => closeMenus());
document.addEventListener('keydown', e => { if (e.key === 'Escape') { closeMenus(); closeDrawer(); const m = $('#shareModal'); if (m) m.classList.add('hidden'); } });
function setActionsEnabled(on) {
  ['#exportBtn', '#shareBtn'].forEach(id => { const b = $(id); if (b) b.disabled = !on; });
}

// ---------------------------------------------------------------- reports
const safeName = d => (d.event?.event_type || 'event-plan').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'event-plan';
function csvCell(v) { v = String(v ?? ''); return /[",\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; }
function reportCsv(d) {
  const p = d.plan || {}, out = [];
  const row = a => out.push(a.map(csvCell).join(','));
  row(['SCHEDULE']); row(['Time', 'Activity', 'Duration', 'Notes']);
  (p.schedule || []).forEach(x => row([x.time, x.activity, x.duration, x.notes]));
  out.push(''); row(['BUDGET (INR)']); row(['Item', 'Amount', 'Reason']);
  (p.budget || []).forEach(x => row([x.item, x.amount, x.reason]));
  row(['Allocated total', d.budget_total, '']);
  out.push(''); row(['CHECKLIST']); row(['Task', 'When', 'Priority']);
  (p.checklist || []).forEach(x => row([x.task, x.when, x.priority]));
  return '\uFEFF' + out.join('\r\n');
}
function reportHtml(d) {
  const p = d.plan || {}, e = d.event || {}, r = d.review || {};
  const rows = (arr, fn) => (arr || []).map(fn).join('');
  const table = (head, body) => `<table><thead><tr>${head.map(h => `<th>${h}</th>`).join('')}</tr></thead><tbody>${body || `<tr><td colspan="${head.length}">Nothing listed.</td></tr>`}</tbody></table>`;
  const li = arr => `<ul>${rows(arr, x => `<li>${esc(x)}</li>`) || '<li>None.</li>'}</ul>`;
  const loc = e.location && e.location !== 'Not specified' ? e.location : 'Not specified';
  return `<!doctype html><html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word"><head><meta charset="utf-8"><title>${esc(e.event_type)} plan</title>
<style>
@page{margin:16mm}
body{font:14px/1.55 Calibri,Arial,sans-serif;color:#1d2118;max-width:880px;margin:32px auto;padding:0 20px}
h1{font-size:28px;margin:0 0 4px;color:#1d2118}h2{font-size:17px;margin:28px 0 8px;padding-bottom:5px;border-bottom:2px solid #8fbf2a;color:#2d4a0a;page-break-after:avoid}
.sub{color:#5b6155;margin:0 0 14px}.sum{background:#f3f6ec;border-left:4px solid #8fbf2a;padding:10px 14px;margin:12px 0}
table{border-collapse:collapse;width:100%;margin:6px 0}th,td{border:1px solid #d8dccf;padding:6px 9px;text-align:left;vertical-align:top;font-size:13px}th{background:#eef2e4}tr{page-break-inside:avoid}
td.n{text-align:right;white-space:nowrap}.kv td:first-child{width:28%;font-weight:bold;background:#f7f9f2}
ul{margin:6px 0;padding-left:20px}li{margin:3px 0}.foot{margin-top:30px;font-size:11px;color:#6b7064;border-top:1px solid #d8dccf;padding-top:8px}
</style></head><body>
<h1>${esc(e.event_type || 'Event')} plan</h1><p class="sub">${esc(prettyDate(e.event_date))} · ${esc(loc)} · ${Number(e.guests || 0).toLocaleString('en-IN')} guests</p>
${p.event_summary ? `<div class="sum">${esc(p.event_summary)}</div>` : ''}
<table class="kv"><tr><td>Total budget</td><td>${esc(money(e.budget))}</td></tr><tr><td>Allocated</td><td>${esc(money(d.budget_total))}</td></tr><tr><td>Review</td><td>${r.approved ? 'Approved' : 'Needs attention'} · risk: ${esc(r.risk_level || 'not rated')}</td></tr></table>
<h2>Schedule</h2>${table(['Time', 'Activity', 'Duration', 'Notes'], rows(p.schedule, x => `<tr><td>${esc(x.time)}</td><td><b>${esc(x.activity)}</b></td><td>${esc(x.duration)}</td><td>${esc(x.notes)}</td></tr>`))}
<h2>Budget</h2>${table(['Item', 'Amount', 'Reason'], rows(p.budget, x => `<tr><td><b>${esc(x.item)}</b></td><td class="n">${esc(money(x.amount))}</td><td>${esc(x.reason)}</td></tr>`) + `<tr><td><b>Allocated total</b></td><td class="n"><b>${esc(money(d.budget_total))}</b></td><td>${esc((d.local_checks || []).join(' '))}</td></tr>`)}
<h2>Action checklist</h2>${table(['', 'Task', 'When', 'Priority'], rows(p.checklist, x => `<tr><td>☐</td><td>${esc(x.task)}</td><td>${esc(x.when)}</td><td>${esc(x.priority || 'normal')}</td></tr>`))}
<h2>Task breakdown</h2>${table(['ID', 'Task', 'Owner', 'Dependency'], rows((d.mastermind || {}).tasks, x => `<tr><td>${esc(x.id)}</td><td>${esc(x.task)}</td><td>${esc(x.owner || 'TBD')}</td><td>${esc(x.dependency || 'None')}</td></tr>`))}
<h2>Review &amp; risks</h2><b>Issues</b>${li(r.issues)}<b>Recommendations</b>${li(r.recommendations)}
<h2>Assumptions</h2>${li(p.assumptions)}
<p class="foot">AI-generated plan. Prices, availability, venue rules and local requirements have not been independently verified. Confirm details with suppliers before making payments.</p>
</body></html>`;
}
function downloadFile(name, content, type) {
  const url = URL.createObjectURL(new Blob([content], {type}));
  const a = document.createElement('a'); a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}
function printHtml(html) {
  const f = document.createElement('iframe'); f.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0';
  document.body.appendChild(f);
  f.contentDocument.open(); f.contentDocument.write(html); f.contentDocument.close();
  setTimeout(() => { try { f.contentWindow.focus(); f.contentWindow.print(); } catch (e) { toast('Could not open the print dialog.'); } setTimeout(() => f.remove(), 60000); }, 350);
}

// ---------------------------------------------------------------- export menu
const EXPORTS = [
  {id: 'pdf', icon: 'PDF', label: 'PDF document', sub: 'Opens print dialog — choose “Save as PDF”'},
  {id: 'doc', icon: 'DOC', label: 'Word document', sub: '.doc — opens in Word and Google Docs'},
  {id: 'md', icon: 'MD', label: 'Markdown', sub: '.md notes, great for Notion or GitHub'},
  {id: 'html', icon: 'HTML', label: 'Web page', sub: '.html — one standalone file'},
  {id: 'csv', icon: 'CSV', label: 'Spreadsheet', sub: '.csv — schedule, budget and checklist'},
  {id: 'txt', icon: 'TXT', label: 'Plain text', sub: '.txt — works anywhere'},
  {id: 'json', icon: 'JSON', label: 'JSON data', sub: '.json — the raw plan'}
];
function exportAs(id) {
  if (!planData) return;
  const n = safeName(planData);
  if (id === 'pdf') printHtml(reportHtml(planData));
  else if (id === 'doc') downloadFile(`${n}.doc`, reportHtml(planData), 'application/msword');
  else if (id === 'html') downloadFile(`${n}.html`, reportHtml(planData), 'text/html;charset=utf-8');
  else if (id === 'md') downloadFile(`${n}.md`, reportMarkdown(planData), 'text/markdown;charset=utf-8');
  else if (id === 'txt') downloadFile(`${n}.txt`, reportMarkdown(planData).replace(/\*\*/g, '').replace(/^#+\s*/gm, ''), 'text/plain;charset=utf-8');
  else if (id === 'csv') downloadFile(`${n}.csv`, reportCsv(planData), 'text/csv;charset=utf-8');
  else if (id === 'json') downloadFile(`${n}.json`, JSON.stringify(planData, null, 2), 'application/json');
  closeMenus();
  toast(id === 'pdf' ? 'Preparing PDF…' : `Exported ${n}.${id}`);
}
function initExportMenu() {
  const btn = $('#exportBtn'), menu = $('#exportMenu'); if (!btn || !menu) return;
  menu.innerHTML = `<div class="menu-title">EXPORT AS</div>` + EXPORTS.map(x =>
    `<button type="button" class="mi" role="menuitem" data-fmt="${x.id}"><i class="mi-ic">${x.icon}</i><span><b>${x.label}</b><small>${x.sub}</small></span></button>`).join('');
  menu.addEventListener('click', e => { const b = e.target.closest('[data-fmt]'); if (b) exportAs(b.dataset.fmt); });
  wireMenu(btn, menu);
}

// ---------------------------------------------------------------- share menu
// provider = { ensure: async () => {read_token, write_token, public}, onManageChange?: fn }
function initShareMenu(provider) {
  const btn = $('#shareBtn'), menu = $('#shareMenu'); if (!btn || !menu) return;
  const canNative = !!navigator.share;
  menu.innerHTML = `<div class="menu-title">SHARE THIS PLAN</div>
    <button type="button" class="mi" role="menuitem" data-act="view"><i class="mi-ic">👁</i><span><b>Copy view-only link</b><small>Anyone with the link can view and export. Turns on public access.</small></span></button>
    <button type="button" class="mi" role="menuitem" data-act="edit"><i class="mi-ic">✎</i><span><b>Copy edit link</b><small>Can edit the brief, regenerate and update. Send to people you trust.</small></span></button>
    <div class="menu-sep"></div>
    <button type="button" class="mi" role="menuitem" data-act="whatsapp"><i class="mi-ic">💬</i><span><b>Send on WhatsApp</b><small>Shares the view-only link</small></span></button>
    <button type="button" class="mi" role="menuitem" data-act="email"><i class="mi-ic">✉</i><span><b>Send by email</b><small>Shares the view-only link</small></span></button>
    ${canNative ? `<button type="button" class="mi" role="menuitem" data-act="native"><i class="mi-ic">⤴</i><span><b>More apps…</b><small>Use your device’s share sheet</small></span></button>` : ''}
    <div class="menu-sep"></div>
    <button type="button" class="mi" role="menuitem" data-act="manage"><i class="mi-ic">⚙</i><span><b>Manage access</b><small>Public switch, reset links, stop sharing</small></span></button>`;
  const viewLink = async () => {
    const st = await provider.ensure();
    if (!st.public) { const r = await shareApi(st.write_token, '/public', 'PUT', {public: true}); st.public = r.public; }
    return shareUrl(st.read_token);
  };
  menu.addEventListener('click', async e => {
    const b = e.target.closest('[data-act]'); if (!b) return;
    const act = b.dataset.act, title = `${planData?.event?.event_type || 'Event'} plan`;
    try {
      if (act === 'manage') { closeMenus(); await openManage(provider); return; }
      b.classList.add('busy');
      if (act === 'edit') { const st = await provider.ensure(); toast(await copyToClipboard(shareUrl(st.write_token)) ? 'Edit link copied' : 'Could not copy — use Manage access'); }
      else {
        const url = await viewLink();
        if (act === 'view') toast(await copyToClipboard(url) ? 'View-only link copied' : 'Could not copy — use Manage access');
        else if (act === 'whatsapp') window.open('https://wa.me/?text=' + encodeURIComponent(`${title}: ${url}`), '_blank', 'noopener');
        else if (act === 'email') location.href = `mailto:?subject=${encodeURIComponent(title)}&body=${encodeURIComponent(`Here is the ${title}:\n${url}`)}`;
        else if (act === 'native') await navigator.share({title, url}).catch(() => {});
      }
      closeMenus();
    } catch (err) { toast(err.message || 'Could not create a share link'); }
    finally { b.classList.remove('busy'); }
  });
  wireMenu(btn, menu);
}
async function openManage(provider) {
  const modal = $('#shareModal'), host = $('#shareModalPanel'); if (!modal) return;
  modal.classList.remove('hidden');
  host.innerHTML = '<p class="privacy">Loading…</p>';
  try {
    const st = await provider.ensure();
    renderSharePanel(host, st, {onRotate: s => provider.changed && provider.changed(s), onStop: () => { modal.classList.add('hidden'); provider.stopped && provider.stopped(); }});
  } catch (err) { host.innerHTML = `<div class="error" style="margin:0">${esc(err.message)}</div>`; }
}
(function wireShareModal() {
  const m = $('#shareModal'); if (!m) return;
  $('#shareClose').addEventListener('click', () => m.classList.add('hidden'));
  m.addEventListener('click', e => { if (e.target === m) m.classList.add('hidden'); });
})();

// ---------------------------------------------------------------- copy plan
function initCopyButton() {
  $('#copyBtn')?.addEventListener('click', async e => {
    if (!planData) return; const b = e.currentTarget, t = b.textContent;
    b.textContent = await copyToClipboard(reportMarkdown(planData)) ? 'Copied ✓' : 'Copy failed';
    setTimeout(() => b.textContent = t, 1600);
  });
}

// ---------------------------------------------------------------- Ask / update drawer
let askCfg = null, askHistory = [], askBusy = false;
const ASK_CHIPS = ['What is the biggest risk?', 'Add a photo booth', 'Cut the budget by 10%', 'Start one hour later'];
function openDrawer() {
  $('#askDrawer').classList.add('open'); $('#askDrawer').setAttribute('aria-hidden', 'false'); $('#drawerScrim').classList.add('show');
  setTimeout(() => $('#askInput').focus(), 250);
  const log = $('#askLog'); log.scrollTop = log.scrollHeight;
}
function closeDrawer() {
  const d = $('#askDrawer'); if (!d) return;
  d.classList.remove('open'); d.setAttribute('aria-hidden', 'true'); $('#drawerScrim').classList.remove('show');
}
function askBubble(role, text, extra = '') {
  const log = $('#askLog'), el = document.createElement('div');
  el.className = `bub ${role}`; el.innerHTML = `<div class="bub-t">${esc(text).replace(/\n/g, '<br>')}</div>${extra}`;
  log.appendChild(el); log.scrollTop = log.scrollHeight; return el;
}
function flashPlan() {
  document.querySelectorAll('#results .panel').forEach(p => { p.classList.remove('flash'); void p.offsetWidth; p.classList.add('flash'); });
}
async function sendAsk(text) {
  text = (text || '').trim(); if (!text || askBusy || !askCfg) return;
  askBusy = true; $('#askSend').disabled = true; $('#askInput').value = '';
  askBubble('user', text);
  askHistory.push({role: 'user', text});
  const typing = askBubble('bot', 'Thinking it through…'); typing.classList.add('typing');
  try {
    const out = await askCfg.send(text, askHistory.slice(-7, -1));
    typing.remove();
    askBubble('bot', out.reply || 'Done.', out.changed ? '<span class="badge ok upd">✓ Plan updated</span>' : '');
    askHistory.push({role: 'assistant', text: out.reply || 'Done.', changed: !!out.changed});
    if (out.changed && out.result) { askCfg.apply(out.result); flashPlan(); }
  } catch (err) {
    typing.remove(); askBubble('bot err', err.message || 'Something went wrong. Try again.');
  } finally {
    askBusy = false; $('#askSend').disabled = false; $('#askInput').focus();
    if (askCfg.storeKey) lsSet(askCfg.storeKey, askHistory.slice(-30));
  }
}
// cfg = { send(message, history) -> {reply, changed, result}, apply(result), storeKey? }
function initAsk(cfg) {
  askCfg = cfg;
  if (!$('#askDrawer')) return;
  askHistory = (cfg.storeKey && lsGet(cfg.storeKey)) || [];
  $('#askLog').innerHTML = '';
  askBubble('bot', 'Ask me anything about this plan — or tell me what to add or change and I’ll update it for you.');
  askHistory.forEach(m => askBubble(m.role === 'user' ? 'user' : 'bot', m.text, m.changed ? '<span class="badge ok upd">✓ Plan updated</span>' : ''));
  $('#askChips').innerHTML = ASK_CHIPS.map(c => `<button type="button" class="chip">${esc(c)}</button>`).join('');
  $('#askChips').addEventListener('click', e => { const c = e.target.closest('.chip'); if (c) sendAsk(c.textContent); });
  $('#askForm').addEventListener('submit', e => { e.preventDefault(); sendAsk($('#askInput').value); });
  $('#askInput').addEventListener('keydown', e => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); sendAsk($('#askInput').value); } });
  $('#askClose').addEventListener('click', closeDrawer);
  $('#drawerScrim').addEventListener('click', closeDrawer);
  $('#askBtn')?.addEventListener('click', openDrawer);
  $('#askFab').addEventListener('click', openDrawer);
}
function showAskFab(on) { $('#askFab')?.classList.toggle('hidden', !on); }

// ---------------------------------------------------------------- file-tree navigation (left side)
function initTree() {
  const tree = $('#subnav'); if (!tree) return;
  const links = [...tree.querySelectorAll('a[data-sec]')];
  links.forEach(a => a.addEventListener('click', e => {
    e.preventDefault();
    document.getElementById(a.dataset.sec)?.scrollIntoView({behavior: 'smooth', block: 'start'});
    links.forEach(l => l.classList.toggle('on', l === a));
  }));
  window.treeSpy = () => {
    let cur = links[0];
    links.forEach(l => { const el = document.getElementById(l.dataset.sec); if (el && el.offsetHeight && el.getBoundingClientRect().top < 200) cur = l; });
    links.forEach(l => l.classList.toggle('on', l === cur));
  };
  addEventListener('scroll', window.treeSpy, {passive: true}); window.treeSpy();
}
function setTreeName(d) { const n = $('#ftName'); if (n) n.textContent = safeName(d) + '-plan'; setTimeout(() => window.treeSpy && window.treeSpy(), 60); }
