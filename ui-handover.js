// GRASS — передачи, сводное внимание и текст для устной передачи (1.7.14).
(function(){
'use strict';

function incoming(){return db.tasks.filter(t=>t.toShift===shift&&t.status==='Передать по смене');}
function pending(){return db.tasks.filter(t=>t.status==='Передать по смене'&&t.toShift&&t.toShift!==shift&&(t.fromShift||t.shift)!==shift);}
function overdueActive(){return db.tasks.filter(t=>{if(t.status==='Выполнена')return false;const d=t.deadline?deadlineText(t.deadline,t.deadlineStoppedAt):null;return !!d?.overdue;});}
function outgoingStuck(){return pending().filter(t=>(t.fromShift||t.shift)===shift);}
function toPassOnShift(){return db.tasks.filter(t=>t.status==='Передать по смене'&&(t.fromShift||t.shift)===shift);}

window.grassShiftAttentionCounts=function(){
  const tablets=window.grassTabletsOutstandingWarn?.()||0;
  return{incoming:incoming().length,pending:pending().length,overdue:overdueActive().length,outgoing:outgoingStuck().length,toPass:toPassOnShift().length,tablets};
};

function returnedLine(t){return t.returnComment?`<span class="handover-returned">↩ Вернул ${esc(t.returnedBy||'')}, смена ${esc(t.returnedShift||'')}: ${esc(t.returnComment)}</span>`:'';}

function renderHandoverBoxes(){
  const inc=incoming(), pen=pending();
  $('handoverBox').style.display=inc.length?'block':'none';
  $('handoverBox').innerHTML=inc.length
    ? `<h3>🔔 Вам передали ${inc.length} ${plural(inc.length,'задачу','задачи','задач')}</h3>
       <div class="handover-from">От смены ${esc([...new Set(inc.map(t=>t.fromShift||t.shift))].join(', '))}</div>
       ${inc.map(t=>`<div class="handover-row"><div class="handover-item" data-id="${t.id}"><b>${esc(t.text)}</b><span>${esc(t.author)} · ${esc(fmtShort(t.date))}</span>${returnedLine(t)}</div><div class="handover-actions"><button type="button" class="handover-accept-one" data-accept-one="${t.id}">✓ Принять</button><button type="button" class="handover-return" data-return="${t.id}">↩ Вернуть</button></div></div>`).join('')}
       <button type="button" id="acceptHandover" class="handover-accept">✓ Принять все</button>`:'';
  $('pendingBox').style.display=pen.length?'block':'none';
  $('pendingBox').innerHTML=pen.length
    ? `<h3>⚠ Не принятые передачи: ${pen.length}</h3>
       <div class="handover-from">Их пока не приняла смена-получатель. Можно принять за себя — в истории будет видно, вместо какой смены.</div>
       ${pen.map(t=>{const w=handoverWait(t);return `<div class="handover-row"><div class="handover-item" data-id="${t.id}"><b>${esc(t.text)}</b><span class="${w.late?'late':''}">Смена ${esc(t.fromShift||t.shift)} → смена ${esc(t.toShift)} · ${esc(w.text)}</span>${returnedLine(t)}</div><div class="handover-actions"><button type="button" class="handover-accept-one" data-accept-instead="${t.id}">✓ Принять за себя</button></div></div>`;}).join('')}`:'';
}

function renderAttentionStrip(){
  const box=$('shiftAttention');
  if(!box)return;
  const c=grassShiftAttentionCounts();
  const hot=c.incoming+c.pending+c.overdue+c.tablets;
  if(!hot){box.hidden=true;box.innerHTML='';return;}
  box.hidden=false;
  const parts=[];
  if(c.incoming)parts.push(`<button type="button" class="shift-attention-chip incoming" data-attn-scroll="handoverBox"><b>${c.incoming}</b> вам передали</button>`);
  if(c.pending)parts.push(`<button type="button" class="shift-attention-chip pending" data-attn-scroll="pendingBox"><b>${c.pending}</b> не приняты</button>`);
  if(c.overdue)parts.push(`<button type="button" class="shift-attention-chip overdue" data-dash="overdue"><b>${c.overdue}</b> просрочено</button>`);
  if(c.outgoing)parts.push(`<span class="shift-attention-chip outgoing"><b>${c.outgoing}</b> с вашей смены ждут приёмки</span>`);
  if(c.tablets)parts.push(`<button type="button" class="shift-attention-chip tablets" data-attn-tablets="1"><b>${c.tablets}</b> планшет${c.tablets===1?'':'ов'} не сданы</button>`);
  box.innerHTML=`<div class="shift-attention-inner"><span class="shift-attention-title">Перед передачей смены</span><div class="shift-attention-chips">${parts.join('')}</div><button type="button" id="shiftAttentionCopy" class="shift-attention-copy" title="Скопировать для устной передачи">Скопировать текст</button></div>`;
  box.querySelectorAll('[data-attn-scroll]').forEach(b=>{b.onclick=()=>{const id=b.dataset.attnScroll,el=$(id);if(el){el.scrollIntoView({behavior:'smooth',block:'nearest'});el.classList.add('attn-flash');setTimeout(()=>el.classList.remove('attn-flash'),1200);}};});
  box.querySelector('[data-dash="overdue"]')?.addEventListener('click',()=>{dashboardFilter='overdue';document.querySelectorAll('.dash-card').forEach(x=>x.classList.toggle('active-filter',x.dataset.dashFilter==='overdue'));render();});
  $('shiftAttentionCopy')?.addEventListener('click',copyVerbalBrief);
  box.querySelector('[data-attn-tablets]')?.addEventListener('click',()=>{
    document.querySelector('nav [data-screen="tablets"]')?.click();
    window.grassRenderTablets?.();
  });
}

function verbalBrief(){
  const c=grassShiftAttentionCounts();
  const lines=[`Смена ${shift}, технолог ${technologist||'—'}, площадка ${currentSite()}.`];
  if(c.incoming)lines.push(`Входящие передачи: ${c.incoming} — нужно принять.`);
  if(c.pending)lines.push(`Не приняты другими сменами: ${c.pending}.`);
  if(c.overdue)lines.push(`Просроченных активных задач: ${c.overdue}.`);
  if(c.outgoing)lines.push(`С нашей смены ждут приёмки: ${c.outgoing}.`);
  if(c.toPass)lines.push(`Отмечено «передать по смене»: ${c.toPass}.`);
  const tabletList=window.grassTabletsOutstandingList?.()||[];
  if(tabletList.length)lines.push(`Планшеты не сданы: ${tabletList.map(x=>`№${x.n} — ${x.holder}`).join(', ')}.`);
  if(lines.length===1)lines.push('Критичных замечаний по передаче нет.');
  return lines.join('\n');
}
function copyVerbalBrief(){
  const text=verbalBrief();
  const done=()=>toast?.('Текст для передачи скопирован.');
  if(navigator.clipboard?.writeText)navigator.clipboard.writeText(text).then(done).catch(()=>toast?.(text));
  else toast?.(text);
}

window.grassRenderHandoverUi=function(){renderHandoverBoxes();renderAttentionStrip();};
window.grassVerbalHandoverBrief=verbalBrief;

renderHooks.push(()=>{renderHandoverBoxes();renderAttentionStrip();});

function bootUi(){
  if(typeof render==='function')render();
  if(typeof renderHistory==='function')renderHistory();
  if(typeof renderStats==='function')renderStats();
  if(typeof renderArchive==='function')renderArchive();
  if(typeof maybeAutoSummary==='function')maybeAutoSummary();
}
bootUi();
})();