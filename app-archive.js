// GRASS — архив задач: автоархивация, перенос, восстановление.
function autoArchiveCompleted(){
  if(!autoArchiveEnabled)return false;
  const cutoff=Date.now()-autoArchiveDays*86400000;
  let changed=false;
  const keep=[];
  for(const task of db.tasks){
    if(task.status==='Выполнена'){
      const completedAt=completedAtOf(task)||parseStoredDate(task.lastActionAt);
      if(completedAt && completedAt.getTime()<=cutoff){
        const n=now();
        const dutyShift=activeShiftAt(n.d)||task.shift||'';
        task.archivedAt=n.iso;
        task.archivedBy='Автоматически';
        task.archivedShift=dutyShift;
        task.archivedFromStatus=task.status;
        task.lastActionBy='Система';
        task.lastActionShift=dutyShift;
        task.lastActionAt=n.iso;
        db.archive.unshift(task);
        db.history.unshift({id:crypto.randomUUID(),taskId:task.id,text:task.text,action:'Задача автоматически перемещена в архив',details:`Автоматическая архивация через ${autoArchiveDays} дней после выполнения`,...(()=>{const at=eventIso(n.d);return {when:at,at};})(),author:'Система',shift:dutyShift,comment:task.comment||'',v:17,deadline:task.deadline||'',status:task.status||''});
        changed=true;
        continue;
      }
    }
    keep.push(task);
  }
  if(changed){db.tasks=keep;syncStatsArchive();conflictQuiet=true;try{save();}finally{conflictQuiet=false;}}
  return changed;
}

function archiveTask(id){
  let idx=db.tasks.findIndex(x=>String(x.id)===String(id));
  if(idx<0)return;
  let task=db.tasks[idx];
  let n=now();
  task.archivedAt=n.iso;
  task.archivedBy=technologist;
  task.archivedShift=shift;
  task.archivedFromStatus=task.status;
  task.lastActionBy=technologist;
  task.lastActionShift=shift;
  task.lastActionAt=n.iso;
  db.tasks.splice(idx,1);
  db.archive.unshift(task);
  db.history.unshift({id:crypto.randomUUID(),taskId:task.id,text:task.text,action:'Задача перемещена в архив',details:`Удалил: ${technologist}, смена ${shift}`,...(()=>{const at=eventIso(n.d);return {when:at,at};})(),author:technologist,shift:shift,comment:task.comment||'',v:17,deadline:task.deadline||'',status:task.status||''});
  syncStatsArchive();
  save();
  render();renderHistory();renderStats();renderArchive();syncArchiveClearState();
}

function renderArchive(){
  let items=db.archive||[];
  const shown=items.slice(0,archiveLimit);
  $('archive').innerHTML=items.length ? `<div class="archive-grid">${shown.map(t=>{
    let histCount=taskHistoryNewestFirst(t.id).length;
    return `<article class="archive-card" data-archive-id="${t.id}">
      <h3>${esc(t.text)}</h3>
      <p>${esc(fmtShort(t.date))} · Автор: ${esc(t.author||'')} · смена ${esc(t.shift||'')}</p>${restoredLine(t)}
      <p>Удалена: ${esc(fmtShort(t.archivedAt))} · ${esc(t.archivedBy||'')} · смена ${esc(t.archivedShift||'')}</p>${t.assignee?`<p>👤 Исполнитель: ${esc(t.assignee)}</p>`:''}${(t.attachments||[]).length?`<div class="archive-attach">${attachmentItemsHtml(t.attachments)}</div>`:''}
      <p>Статус до удаления: <b>${esc(t.archivedFromStatus||t.status||'')}</b></p>
      <div class="archive-actions"><button type="button" class="restore" data-restore="${t.id}">↻ Восстановить</button></div>
      <details class="archive-history" data-hist-task="${esc(t.id)}"><summary>Показать полную историю (${histCount})</summary></details>
    </article>`;
  }).join('')}</div>${moreButtonHtml('archive',shown.length,items.length)}` : '<div class="empty">Архив пока пуст</div>';
}

let restoreId=null;
function openRestore(id){
  let task=(db.archive||[]).find(x=>String(x.id)===String(id)); if(!task)return;
  restoreId=id;
  $('restoreTaskName').textContent=task.text;
  let hasDeadline=!!task.deadline;
  $('restoreDeadlineWrap').style.display=hasDeadline?'block':'none';
  $('restoreDeadline').required=hasDeadline;
  $('restoreDeadline').value='';
  $('restoreHint').textContent=hasDeadline?'У задачи был дедлайн. При восстановлении задайте новый срок.':'У задачи не было дедлайна — она будет восстановлена без срока.';
  $('restoreDlg').showModal();
}
$('restoreClose').onclick=()=>$('restoreDlg').close();
$('restoreCancel').onclick=()=>$('restoreDlg').close();
$('restoreForm').onsubmit=e=>{e.preventDefault();inBatch(()=>submitRestoreForm());};
function submitRestoreForm(){
  if(!restoreId)return;
  if(SHARED_MODE){pullRemoteChanges();if(!(db.archive||[]).some(x=>String(x.id)===String(restoreId))){$('restoreDlg').close();restoreId=null;toast('Эту задачу уже восстановил или удалил другой технолог.');return;}}
  let idx=(db.archive||[]).findIndex(x=>String(x.id)===String(restoreId)); if(idx<0)return;
  let task=db.archive[idx],n=now(),newDeadline=task.deadline?$('restoreDeadline').value:'';
  if(task.deadline&&!newDeadline)return;
  task.status='В работе';
  task.deadline=newDeadline;
  task.deadlineStoppedAt='';
  task.toShift=null;
  task.restoredAt=n.iso;
  task.restoredBy=technologist;
  task.restoredShift=shift;
  task.holderShift=shift;
  task.lastActionBy=technologist;
  task.lastActionShift=shift;
  task.lastActionAt=n.iso;
  delete task.archivedAt; delete task.archivedBy; delete task.archivedShift; delete task.archivedFromStatus;
  db.archive.splice(idx,1);
  db.tasks.unshift(task);
  logEvent(task,'Задача восстановлена',`Восстановил: ${technologist}, смена ${shift}. Новый рабочий цикл начат ${n.short}.${newDeadline?` Новый срок: ${fmtDeadlineValue(newDeadline)}.`:''}`);
  save();$('restoreDlg').close();restoreId=null;render();renderHistory();renderStats();renderArchive();syncArchiveClearState();
}

$('archive').onclick=e=>{
  let r=e.target.closest('[data-restore]');
  if(r)openRestore(r.dataset.restore);
};

autoArchiveCompleted();
