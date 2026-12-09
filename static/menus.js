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
    m.classList.add('hidden'); w.querySelector('.hbtn, .mini-btn')?.setAttribute('aria-expanded', 'false');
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
