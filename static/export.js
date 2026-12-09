// Section-aware export. Loaded after common.js + menus.js on /plan and /share/*.
//  - every section has its own Export menu (this section / selected / checklist only / everything / zip)
//  - checkboxes on each section + tree row + "Select all" bar drive the "Selected sections" scope
//  - one builder per format, all fed by the same section models, so files can never drift apart
const SECTIONS = [
  {key: 'overview',    label: 'Overview',       file: 'overview'},
  {key: 'schedule',    label: 'Schedule',       file: 'schedule'},
  {key: 'budget',      label: 'Budget',         file: 'budget'},
  {key: 'checklist',   label: 'Checklist',      file: 'checklist'},
  {key: 'tasks',       label: 'Task breakdown', file: 'tasks'},
  {key: 'review',      label: 'Review & risks', file: 'review'},
  {key: 'assumptions', label: 'Assumptions',    file: 'assumptions'}
];
const ALL_KEYS = SECTIONS.map(s => s.key);
const FORMATS = [
  {id: 'pdf', label: 'PDF', ext: 'pdf', mime: 'application/pdf'},
  {id: 'doc', label: 'DOC', ext: 'doc', mime: 'application/msword'},
  {id: 'md', label: 'MD', ext: 'md', mime: 'text/markdown;charset=utf-8'},
  {id: 'html', label: 'HTML', ext: 'html', mime: 'text/html;charset=utf-8'},
  {id: 'csv', label: 'CSV', ext: 'csv', mime: 'text/csv;charset=utf-8'},
  {id: 'txt', label: 'TXT', ext: 'txt', mime: 'text/plain;charset=utf-8'},
  {id: 'json', label: 'JSON', ext: 'json', mime: 'application/json'}
];
const selected = new Set();
let exportFmt = 'pdf';
function setExportMode(on) {
  const r = document.querySelector('#results'); if (!r) return;
  r.classList.toggle('export-mode', !!on);
  if (!on) { selected.clear(); syncSel(); }                                        // leaving export mode also clears the selection
}

const safeName = d => (d.event?.event_type || 'event-plan').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'event-plan';
function csvCell(v) {
  if (typeof v === 'string' && /^[=+\-@\t\r]/.test(v)) v = "'" + v;          // block spreadsheet formula injection
  v = String(v ?? ''); return /[",\n\r]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v;
}
function currentChecks() {                                                      // ticked tasks, read from the live checklist
  const s = new Set();
  document.querySelectorAll('#checklist input[type=checkbox]').forEach(b => { if (b.checked) s.add(b.dataset.task); });
  return s;
}

// ---------------------------------------------------------------- section models
// Each model: {title, text?, kv?:[[k,v]], head?, rows?, checkCol?, lists?:[[name,[...]]], list?:[...]}
function sectionModels(d, forCsv) {
  const p = d.plan || {}, e = d.event || {}, r = d.review || {}, mm = d.mastermind || {}, done = currentChecks();
  const amt = v => forCsv ? (Number(v) || 0) : money(v);
  const loc = e.location && e.location !== 'Not specified' ? e.location : 'Not specified';
  const perHead = e.guests > 0 && d.budget_total != null ? money(Math.round(d.budget_total / e.guests)) : '—';
  const sched = p.schedule || [], bud = p.budget || [], chk = p.checklist || [], tasks = mm.tasks || [];
  const has = (arr, k) => arr.some(x => x && x[k]);
  const hCat = has(sched, 'category'), bCat = has(bud, 'category'), cOwn = has(chk, 'owner'), tWs = has(tasks, 'workstream'), tDue = has(tasks, 'due');
  const lists = [['Risks', mm.risks || []], ['Open questions', mm.open_questions || []]].filter(l => l[1].length);
  return {
    overview: {title: 'Overview', text: p.event_summary || '', kv: [
      ['Event', e.event_type || 'Event'], ['Date', prettyDate(e.event_date)], ['Location', loc],
      ['Guests', Number(e.guests || 0).toLocaleString('en-IN')], ['Total budget', amt(e.budget)], ['Allocated', amt(d.budget_total)],
      ['Per guest', perHead], ['Review', `${r.approved ? 'Approved' : 'Needs attention'} · risk: ${r.risk_level || 'not rated'}`]]},
    schedule: {title: 'Schedule', head: ['Time', 'Activity', 'Duration', ...(hCat ? ['Category'] : []), 'Notes'],
      rows: sched.map(x => [x.time, x.activity, x.duration, ...(hCat ? [x.category || ''] : []), x.notes])},
    budget: {title: forCsv ? 'Budget (INR)' : 'Budget', head: ['Item', 'Amount', ...(bCat ? ['Category'] : []), 'Reason'],
      rows: [...bud.map(x => [x.item, amt(x.amount), ...(bCat ? [x.category || ''] : []), x.reason]),
             ['Allocated total', amt(d.budget_total), ...(bCat ? [''] : []), (d.local_checks || []).join(' ')]]},
    checklist: {title: 'Action checklist', checkCol: true, head: ['Done', 'Task', 'When', 'Priority', ...(cOwn ? ['Owner'] : [])],
      rows: chk.map(x => [done.has(x.task), x.task, x.when, x.priority || 'medium', ...(cOwn ? [x.owner || ''] : [])])},
    tasks: {title: 'Task breakdown', head: ['ID', 'Task', ...(tWs ? ['Workstream'] : []), 'Owner', ...(tDue ? ['Due'] : []), 'Dependency'],
      rows: tasks.map(x => [x.id, x.task, ...(tWs ? [x.workstream || ''] : []), x.owner || 'TBD', ...(tDue ? [x.due || ''] : []), x.dependency || 'None']), lists},
    review: {title: 'Review & risks', kv: [['Approved', r.approved ? 'Yes' : 'Needs attention'], ['Risk', r.risk_level || 'Not rated']],
      lists: [['Issues', r.issues || []], ['Recommendations', r.recommendations || []]]},
    assumptions: {title: 'Assumptions', list: p.assumptions || []}
  };
}
function jsonParts(d, keys) {
  const p = d.plan || {}, done = currentChecks();
  const all = {
    overview: {event: d.event, event_summary: p.event_summary, budget_total: d.budget_total},
    schedule: p.schedule || [],
    budget: {items: p.budget || [], allocated: d.budget_total, notes: d.local_checks || []},
    checklist: (p.checklist || []).map(x => ({...x, done: done.has(x.task)})),
    tasks: d.mastermind || {},
    review: d.review || {},
    assumptions: p.assumptions || []
  };
  return Object.fromEntries(keys.map(k => [k, all[k]]));
}

// ---------------------------------------------------------------- renderers
const mdCell = v => String(v ?? '').replace(/\|/g, '\\|').replace(/\s*[\r\n]+\s*/g, ' ');
function mdSection(m) {
  const o = [`## ${m.title}`, ''];
  if (m.text) o.push(m.text, '');
  if (m.kv) { m.kv.forEach(([k, v]) => o.push(`- **${k}:** ${v}`)); o.push(''); }
  if (m.rows && m.checkCol) {
    m.rows.forEach(r => o.push(`- [${r[0] ? 'x' : ' '}] **${r[1]}**${[r[2], r[3] && r[3] + ' priority', r[4]].filter(Boolean).length ? ' — ' + [r[2], r[3] && r[3] + ' priority', r[4]].filter(Boolean).join(' · ') : ''}`));
    if (!m.rows.length) o.push('_Nothing listed._');
    o.push('');
  } else if (m.rows) {
    if (m.rows.length) { o.push(`| ${m.head.join(' | ')} |`, `| ${m.head.map(() => '---').join(' | ')} |`, ...m.rows.map(r => `| ${r.map(mdCell).join(' | ')} |`)); }
    else o.push('_Nothing listed._');
    o.push('');
  }
  (m.lists || []).forEach(([n, a]) => { o.push(`### ${n}`, ...(a.length ? a.map(x => `- ${x}`) : ['- None.']), ''); });
  if (m.list) o.push(...(m.list.length ? m.list.map(x => `- ${x}`) : ['- None.']), '');
  return o.join('\n');
}
function txtSection(m) {
  const o = [m.title.toUpperCase(), '='.repeat(Math.max(m.title.length, 3))];
  if (m.text) o.push(m.text, '');
  (m.kv || []).forEach(([k, v]) => o.push(`${k}: ${v}`));
  (m.rows || []).forEach(r => o.push(m.checkCol ? `[${r[0] ? 'x' : ' '}] ${r.slice(1).filter(Boolean).join(' | ')}` : `- ${r.filter(c => c !== '' && c != null).join(' | ')}`));
  (m.lists || []).forEach(([n, a]) => { o.push('', n + ':', ...(a.length ? a : ['None.']).map(x => `- ${x}`)); });
  if (m.list) o.push(...(m.list.length ? m.list : ['None.']).map(x => `- ${x}`));
  return o.join('\n') + '\n';
}
function csvSection(m, out) {
  const row = a => out.push(a.map(csvCell).join(','));
  row([m.title.toUpperCase()]);
  if (m.text) row(['Summary', m.text]);
  if (m.kv) { row(['Field', 'Value']); m.kv.forEach(row); }
  if (m.rows) { row(m.head); m.rows.forEach(r => row(m.checkCol ? [r[0] ? 'Yes' : 'No', ...r.slice(1)] : r)); }
  (m.lists || []).forEach(([n, a]) => { row([n]); a.forEach(x => row([x])); });
  if (m.list) m.list.forEach(x => row([x]));
  out.push('');
}
function htmlSection(m) {
  const li = a => `<ul>${(a.length ? a : ['None.']).map(x => `<li>${esc(x)}</li>`).join('')}</ul>`;
  let h = `<h2>${esc(m.title)}</h2>`;
  if (m.text) h += `<div class="sum">${esc(m.text)}</div>`;
  if (m.kv) h += `<table class="kv">${m.kv.map(([k, v]) => `<tr><td>${esc(k)}</td><td>${esc(v)}</td></tr>`).join('')}</table>`;
  if (m.rows) {
    const money_col = m.head.indexOf('Amount');
    h += `<table><thead><tr>${m.head.map(x => `<th scope="col">${esc(x)}</th>`).join('')}</tr></thead><tbody>${m.rows.length ? m.rows.map(r => `<tr>${r.map((c, i) => `<td${i === money_col ? ' class="n"' : ''}>${m.checkCol && i === 0 ? (c ? '☑' : '☐') : esc(c)}</td>`).join('')}</tr>`).join('') : `<tr><td colspan="${m.head.length}">Nothing listed.</td></tr>`}</tbody></table>`;
  }
  (m.lists || []).forEach(([n, a]) => { h += `<b>${esc(n)}</b>${li(a)}`; });
  if (m.list) h += li(m.list);
  return h;
}
const HTML_CSS = `@page{margin:16mm}
body{font:14px/1.55 Calibri,Arial,sans-serif;color:#1d2118;max-width:880px;margin:32px auto;padding:0 20px}
h1{font-size:28px;margin:0 0 4px;color:#1d2118}h2{font-size:17px;margin:28px 0 8px;padding-bottom:5px;border-bottom:2px solid #8fbf2a;color:#2d4a0a;page-break-after:avoid}
.sub{color:#5b6155;margin:0 0 14px}.sum{background:#f3f6ec;border-left:4px solid #8fbf2a;padding:10px 14px;margin:12px 0}
table{border-collapse:collapse;width:100%;margin:6px 0}th,td{border:1px solid #d8dccf;padding:6px 9px;text-align:left;vertical-align:top;font-size:13px}th{background:#eef2e4}tr{page-break-inside:avoid}
td.n{text-align:right;white-space:nowrap}.kv td:first-child{width:28%;font-weight:bold;background:#f7f9f2}
ul{margin:6px 0;padding-left:20px}li{margin:3px 0}.foot{margin-top:30px;font-size:11px;color:#6b7064;border-top:1px solid #d8dccf;padding-top:8px}`;
const DISCLAIMER = 'AI-generated plan. Prices, availability, venue rules and local requirements have not been independently verified. Confirm details with suppliers before making payments.';

function docHeader(d, keys) {
  const e = d.event || {}, loc = e.location && e.location !== 'Not specified' ? e.location : 'Not specified';
  const scope = keys.length === ALL_KEYS.length ? '' : ' — ' + keys.map(k => SECTIONS.find(s => s.key === k).label).join(', ');
  return {title: `${e.event_type || 'Event'} plan${scope}`, sub: `${prettyDate(e.event_date)} · ${loc} · ${Number(e.guests || 0).toLocaleString('en-IN')} guests`};
}
function buildDoc(fmt, d, keys) {
  const models = sectionModels(d, fmt === 'csv'), hd = docHeader(d, keys);
  if (fmt === 'md') return [`# ${hd.title}`, '', `_${hd.sub}_`, '', ...keys.map(k => mdSection(models[k])), '---', DISCLAIMER].join('\n');
  if (fmt === 'txt') return [hd.title.toUpperCase(), hd.sub, '', ...keys.map(k => txtSection(models[k])), DISCLAIMER].join('\n');
  if (fmt === 'csv') { const out = []; keys.forEach(k => csvSection(models[k], out)); return '\uFEFF' + out.join('\r\n'); }
  if (fmt === 'json') {
    if (keys.length === ALL_KEYS.length) return JSON.stringify({...d, done_tasks: [...currentChecks()]}, null, 2);
    return JSON.stringify({event: (d.event || {}).event_type, sections: jsonParts(d, keys)}, null, 2);
  }
  return `<!doctype html><html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word"><head><meta charset="utf-8"><title>${esc(hd.title)}</title><style>\n${HTML_CSS}\n</style></head><body>\n<h1>${esc(hd.title)}</h1><p class="sub">${esc(hd.sub)}</p>\n${keys.map(k => htmlSection(models[k])).join('\n')}\n<p class="foot">${esc(DISCLAIMER)}</p>\n</body></html>`;
}
function reportMarkdown(d) { return buildDoc('md', d, ALL_KEYS); }              // used by the Copy button

// ---------------------------------------------------------------- tiny ZIP writer (STORE, no compression, no library)
const CRC_T = (() => { const t = []; for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
const crc32 = u8 => { let c = 0xFFFFFFFF; for (let i = 0; i < u8.length; i++) c = CRC_T[(c ^ u8[i]) & 255] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; };
function makeZip(files) {                                                         // files: [{name, data: string}]
  const enc = new TextEncoder(), parts = [], central = [], now = new Date();
  const time = (now.getHours() << 11) | (now.getMinutes() << 5) | (now.getSeconds() >> 1);
  const date = ((now.getFullYear() - 1980) << 9) | ((now.getMonth() + 1) << 5) | now.getDate();
  let off = 0;
  for (const f of files) {
    const nm = enc.encode(f.name), data = enc.encode(f.data), crc = crc32(data);
    const lh = new DataView(new ArrayBuffer(30));
    lh.setUint32(0, 0x04034b50, true); lh.setUint16(4, 20, true); lh.setUint16(6, 0x0800, true); lh.setUint16(8, 0, true);
    lh.setUint16(10, time, true); lh.setUint16(12, date, true); lh.setUint32(14, crc, true);
    lh.setUint32(18, data.length, true); lh.setUint32(22, data.length, true); lh.setUint16(26, nm.length, true); lh.setUint16(28, 0, true);
    parts.push(lh, nm, data);
    const ch = new DataView(new ArrayBuffer(46));
    ch.setUint32(0, 0x02014b50, true); ch.setUint16(4, 20, true); ch.setUint16(6, 20, true); ch.setUint16(8, 0x0800, true); ch.setUint16(10, 0, true);
    ch.setUint16(12, time, true); ch.setUint16(14, date, true); ch.setUint32(16, crc, true);
    ch.setUint32(20, data.length, true); ch.setUint32(24, data.length, true); ch.setUint16(28, nm.length, true); ch.setUint32(42, off, true);
    central.push(ch, nm);
    off += 30 + nm.length + data.length;
  }
  const csize = central.reduce((a, x) => a + x.byteLength, 0), end = new DataView(new ArrayBuffer(22));
  end.setUint32(0, 0x06054b50, true); end.setUint16(8, files.length, true); end.setUint16(10, files.length, true);
  end.setUint32(12, csize, true); end.setUint32(16, off, true);
  return new Blob([...parts, ...central, end], {type: 'application/zip'});
}
function downloadFile(name, content, type) {
  const url = URL.createObjectURL(content instanceof Blob ? content : new Blob([content], {type}));
  const a = document.createElement('a'); a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

function printHtml(html) {                                                        // PDF = browser print dialog on a hidden iframe
  const f = document.createElement('iframe'); f.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0';
  document.body.appendChild(f);
  f.contentDocument.open(); f.contentDocument.write(html); f.contentDocument.close();
  setTimeout(() => { try { f.contentWindow.focus(); f.contentWindow.print(); } catch (e) { toast('Could not open the print dialog.'); } setTimeout(() => f.remove(), 60000); }, 350);
}

// ---------------------------------------------------------------- doing the export
const fmtInfo = id => FORMATS.find(f => f.id === id) || FORMATS[0];
function scopeKeys(scope, section) {
  if (scope === 'section') return [section];
  if (scope === 'selected') return ALL_KEYS.filter(k => selected.has(k));
  if (scope === 'checklist') return ['checklist'];
  return ALL_KEYS;
}
async function doExport(scope, section) {
  if (!planData) return;
  const n = safeName(planData);
  if (scope === 'copy') { toast(await copyToClipboard(buildDoc('md', planData, [section])) ? 'Section copied as Markdown' : 'Could not copy'); return; }
  if (scope === 'zip') {
    const f = fmtInfo(exportFmt === 'pdf' ? 'html' : exportFmt);
    downloadFile(`${n}-sections.zip`, makeZip(SECTIONS.map((s, i) => ({name: `${String(i + 1).padStart(2, '0')}-${s.file}.${f.ext}`, data: buildDoc(f.id, planData, [s.key])}))), 'application/zip');
    toast(exportFmt === 'pdf' ? 'Zip saved (PDF can’t be zipped, so files are .html)' : `Saved ${n}-sections.zip`); return;
  }
  const keys = scopeKeys(scope, section);
  if (!keys.length) { toast('Tick at least one section first'); return; }
  const f = fmtInfo(exportFmt), all = keys.length === ALL_KEYS.length;
  const base = all ? n : keys.length === 1 ? `${n}-${keys[0]}` : `${n}-selected`;
  const out = buildDoc(f.id, planData, keys);
  if (f.id === 'pdf') { printHtml(buildDoc('html', planData, keys)); toast('Preparing PDF…'); }
  else { downloadFile(`${base}.${f.ext}`, out, f.mime); toast(`Saved ${base}.${f.ext}`); }
}

// ---------------------------------------------------------------- menus
function exportMenuHtml(section) {
  const n = selected.size, sec = SECTIONS.find(s => s.key === section);
  const row = (scope, ic, title, sub, off) => `<button type="button" class="mi" role="menuitem" data-scope="${scope}" ${off ? 'disabled' : ''}><i class="mi-ic">${ic}</i><span><b>${title}</b><small>${sub}</small></span></button>`;
  return `<div class="menu-title">FORMAT</div>
    <div class="fmt-row" role="radiogroup" aria-label="File format">${FORMATS.map(f => `<button type="button" class="chip ${f.id === exportFmt ? 'on' : ''}" role="radio" aria-checked="${f.id === exportFmt}" data-fmt="${f.id}">${f.label}</button>`).join('')}</div>
    <div class="menu-sep"></div><div class="menu-title">WHAT TO DOWNLOAD</div>
    ${sec ? row('section', '▤', 'Only this section', esc(sec.label)) : ''}
    ${row('selected', '☑', `Selected sections (${n})`, n ? 'Everything you ticked, in one file' : 'Tick sections with the checkboxes first', !n)}
    ${section !== 'checklist' ? row('checklist', '✓', 'Checklist only', 'Tasks with their done / not done state') : ''}
    ${row('all', '▣', 'Everything — all in one file', 'Overview, schedule, budget, checklist, tasks, review')}
    ${row('zip', '⧉', 'Everything — one file per section', exportFmt === 'pdf' ? '.zip · PDF can’t be zipped, so files are saved as .html' : '.zip with a separate file for each section')}
    ${sec ? row('copy', '⎘', 'Copy this section', 'Markdown to your clipboard') : ''}`;
}
function syncSel() {
  document.querySelectorAll('[data-sel]').forEach(i => { i.checked = selected.has(i.dataset.sel); });
  const n = selected.size, all = $('#selAll');
  if (all) { all.checked = n === ALL_KEYS.length; all.indeterminate = n > 0 && n < ALL_KEYS.length; }
  const c = $('#selCount'); if (c) c.textContent = `${n} of ${ALL_KEYS.length} selected`;
  const b = $('#selExportBtn'); if (b) b.disabled = !n;
  $('#selbar')?.classList.toggle('on', n > 0);
  document.querySelectorAll('.sec-tools [data-sel]').forEach(i => i.closest('.panel')?.classList.toggle('picked', i.checked));
}
function initExportMenu() {
  const saved = lsGet('trio:fmt'); if (FORMATS.some(f => f.id === saved)) exportFmt = saved;
  const wire = (btn, menu, section) => {
    if (!btn || !menu) return;
    const paint = () => { menu.innerHTML = exportMenuHtml(section); };
    wireMenu(btn, menu, paint);
    menu.addEventListener('click', e => {
      const f = e.target.closest('[data-fmt]');
      if (f) { exportFmt = f.dataset.fmt; lsSet('trio:fmt', exportFmt); paint(); return; }
      const s = e.target.closest('[data-scope]');
      if (s && !s.disabled) { closeMenus(); doExport(s.dataset.scope, section); setExportMode(false); }
    });
  };
  wire($('#exportBtn'), $('#exportMenu'), null);                                  // header: whole-plan scopes
  document.querySelectorAll('[data-export-btn]').forEach(b => wire(b, b.parentElement.querySelector('[data-export-menu]'), b.dataset.exportBtn));
  wire($('#selExportBtn'), $('#selExportMenu'), null);                            // selection bar
  document.addEventListener('change', e => {
    const t = e.target;
    if (t.matches('[data-sel]')) { t.checked ? selected.add(t.dataset.sel) : selected.delete(t.dataset.sel); syncSel(); }
    else if (t.id === 'selAll') { selected.clear(); if (t.checked) ALL_KEYS.forEach(k => selected.add(k)); syncSel(); }
  });
  // Selection checkboxes + select-all bar stay hidden until an Export button reveals them.
  const enter = () => setExportMode(true);
  $('#exportBtn')?.addEventListener('click', enter);
  $('#selExportBtn')?.addEventListener('click', enter);
  document.querySelectorAll('[data-export-btn]').forEach(b => b.addEventListener('click', enter));
  $('#selDone')?.addEventListener('click', () => setExportMode(false));
  document.addEventListener('keydown', e => { if (e.key === 'Escape') setExportMode(false); });
  syncSel();
}
