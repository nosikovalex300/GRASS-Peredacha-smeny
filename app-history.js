// GRASS — экран истории задач.
function renderHistory(){
  let q=($('historySearch')?.value||'').trim().toLowerCase();
  if(q!==historyQuery){historyQuery=q;historyLimit=PAGE_SIZE;}
  let archivedIds=new Set([...(db.archive||[]).map(t=>String(t.id)),...(db.clearedArchiveIds||[]).map(String)]);
  let groups=[];
  for(const [id,hist] of historyGroups()){
    if(archivedIds.has(id)||id.startsWith('__'))continue;
    if(q&&!String(hist[0].text||'').toLowerCase().includes(q))continue;
    groups.push(hist);
  }
  const shown=groups.slice(0,historyLimit);
  $('history').innerHTML=groups.length
    ? `<div class="archive-grid">${shown.map(hist=>{
        let latest=hist[0];
        return `<article class="archive-card history-task-card">
          <h3>${esc(latest.text)}</h3>
          <p><b>Последнее изменение:</b> ${esc(latest.action)}</p>
          <p>${esc(fmtShort(latest.when))} · ${esc(latest.author||'')} · смена ${esc(latest.shift||'')}</p>
          <p>${esc(latest.details||'')}</p>
          ${historyCardDeadlineHtml(latest)}
          <details class="archive-history" data-hist-task="${esc(latest.taskId)}" data-hist-deadline="1"><summary>Показать полную историю (${hist.length})</summary></details>
        </article>`;
      }).join('')}</div>${moreButtonHtml('history',shown.length,groups.length)}`
    : '<div class="empty">История пока пуста</div>';
}
function fillHistoryDetails(e){
  const d=e.target;
  if(!(d instanceof HTMLDetailsElement)||!d.open||d.dataset.filled||!d.dataset.histTask)return;
  d.dataset.filled='1';
  d.insertAdjacentHTML('beforeend',historyMiniHtml(taskHistoryNewestFirst(d.dataset.histTask),!!d.dataset.histDeadline));
}
['history','archive'].forEach(id=>$(id)?.addEventListener('toggle',fillHistoryDetails,true));
document.addEventListener('click',e=>{
  const b=e.target.closest('[data-more]');if(!b)return;
  if(b.dataset.more==='history'){historyLimit+=PAGE_SIZE;renderHistory();}
  if(b.dataset.more==='archive'){archiveLimit+=PAGE_SIZE;renderArchive();}
});
$('historySearch')?.addEventListener('input',renderHistory);
