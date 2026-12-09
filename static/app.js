const form=document.querySelector('#eventForm'), loading=document.querySelector('#loading'), errorBox=document.querySelector('#error'), results=document.querySelector('#results');
const stages=[["Mastermind is breaking down your event.","Mapping tasks and dependencies..."],["Workhorse is building the plan.","Drafting schedule, budget and checklist..."],["Devil's Advocate is reviewing it.","Checking for gaps, risks and budget issues..."],["Workhorse is revising the plan.","Applying the review feedback..."],["Final review in progress.","Checking the revised plan..."]];
function esc(v){return String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));}
function money(v){return '₹'+Number(v||0).toLocaleString('en-IN',{maximumFractionDigits:2});}
function listEntries(items,fn){return (items||[]).map(fn).join('')||'<p class="privacy">No items returned.</p>';}
form.addEventListener('submit',async e=>{
 e.preventDefault();errorBox.classList.add('hidden');results.classList.add('hidden');loading.classList.remove('hidden');
 const btn=document.querySelector('#submitBtn');btn.disabled=true;btn.textContent='Agents working...';
 let stage=0;document.querySelector('#loadingTitle').textContent=stages[0][0];document.querySelector('#loadingText').textContent=stages[0][1];
 const ticker=setInterval(()=>{stage=Math.min(stage+1,stages.length-1);document.querySelector('#loadingTitle').textContent=stages[stage][0];document.querySelector('#loadingText').textContent=stages[stage][1]},8500);
 const fd=new FormData(form), payload=Object.fromEntries(fd.entries());
 try{
  const r=await fetch('/api/plan',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload)});
  const data=await r.json();if(!r.ok)throw new Error(data.error||'Request failed');
  render(data);results.classList.remove('hidden');results.scrollIntoView({behavior:'smooth'});
 }catch(err){errorBox.textContent=err.message;errorBox.classList.remove('hidden')}
 finally{clearInterval(ticker);loading.classList.add('hidden');btn.disabled=false;btn.innerHTML='Build my event plan <span>↗</span>'}
});
function render(d){
 const p=d.plan||{},rev=d.review||{},ev=d.event||{};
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
document.querySelector('#printBtn').addEventListener('click',()=>window.print());
