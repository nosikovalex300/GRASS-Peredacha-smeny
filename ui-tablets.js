// GRASS — учёт планшетов: общая база площадки, история, ремонт, выгрузка.
(function(){
'use strict';
const DEFAULT_COUNT=10;
const MAX_TABLET_NUM=999;
const WARN_BEFORE_MIN=30;
const storageKey=()=>`grass_tablets_v01|${currentSite()}`;

function windowMeta(at=new Date()){
  const w=GrassShifts.windowAt(at);
  if(!w?.start)return null;
  return{shiftKey:w.start.toISOString(),shift:w.shift,mode:w.mode,start:w.start,end:w.end};
}

function emptyRow(n){
  return{
    n,holder:'',comment:'',commentLogged:'',commentBy:'',commentShift:'',commentShiftKey:'',
    takenOk:false,givenOk:false,repair:false,carryFrom:null,lastAt:'',rev:0,photos:[]
  };
}
function emptyRows(){
  return Array.from({length:DEFAULT_COUNT},(_,i)=>emptyRow(i+1));
}
function tabletNum(r,i){
  const n=Number(r?.n);
  return Number.isInteger(n)&&n>=1&&n<=MAX_TABLET_NUM?n:i+1;
}

function normalizeRow(r,n){
  const holder=String(r?.holder||r?.taken||'').trim();
  const comment=String(r?.comment||'');
  return{
    n,holder,comment,
    commentLogged:String(r?.commentLogged??comment),
    commentBy:String(r?.commentBy||''),
    commentShift:String(r?.commentShift||''),
    commentShiftKey:String(r?.commentShiftKey||''),
    takenOk:!!r?.takenOk,givenOk:!!r?.givenOk,repair:!!r?.repair,
    carryFrom:r?.carryFrom||null,
    lastAt:String(r?.lastAt||''),
    rev:Number(r?.rev)||0,
    photos:normalizePhotos(r?.photos)
  };
}
function normalizePhotos(list){
  return Array.isArray(list)?list.filter(x=>x&&x.stored&&x.name).map(x=>({
    id:String(x.id||x.stored),name:String(x.name),stored:String(x.stored),size:Number(x.size)||0,addedAt:String(x.addedAt||'')
  })):[];
}
function normalizeRemoved(list){
  const map=new Map();
  for(const x of Array.isArray(list)?list:[]){
    const n=Number(x?.n);
    if(!Number.isInteger(n)||n<1||n>MAX_TABLET_NUM)continue;
    const item={n,rev:Number(x.rev)||0,lastAt:String(x.lastAt||'')};
    const prev=map.get(n);
    if(!prev||item.rev>prev.rev||(item.rev===prev.rev&&item.lastAt>=prev.lastAt))map.set(n,item);
  }
  return [...map.values()];
}
function rowAlive(row,removed){
  const tomb=(removed||[]).find(x=>x.n===row.n);
  if(!tomb)return true;
  if((row.rev||0)!==(tomb.rev||0))return (row.rev||0)>(tomb.rev||0);
  return (row.lastAt||'')>(tomb.lastAt||'');
}
function normalizeRows(list,removed){
  const tombs=normalizeRemoved(removed);
  if(!Array.isArray(list)||!list.length)return tombs.length?[]:emptyRows();
  const seen=new Set();
  const rows=[];
  list.forEach((r,i)=>{
    const n=tabletNum(r,i);
    if(seen.has(n))return;
    seen.add(n);
    const row=normalizeRow(r,n);
    if(rowAlive(row,tombs))rows.push(row);
  });
  if(rows.length)return rows.sort((a,b)=>a.n-b.n);
  return tombs.length?[]:emptyRows();
}
function normalizeHistory(list){return Array.isArray(list)?list.filter(x=>x&&x.n&&x.id):[];}
function currentOsUser(){try{return String(grassStorage.mode?.()?.osUser||'');}catch(_){return '';}}
function isPhotoName(name){return /\.(jpe?g|png|webp|gif)$/i.test(String(name||''));}
function nextTabletNum(rows){
  return (rows||[]).reduce((m,r)=>Math.max(m,Number(r.n)||0),0)+1;
}
function mergePhotos(a,b){
  const map=new Map();
  for(const p of [...normalizePhotos(a),...normalizePhotos(b)]){
    const key=p.stored||p.id;
    if(key&&!map.has(key))map.set(key,p);
  }
  return [...map.values()];
}
function pickRow(x,y){
  if(!x)return y;
  if(!y)return x;
  const win=(x.rev||0)!==(y.rev||0)?((x.rev||0)>(y.rev||0)?x:y):((x.lastAt||'')>=(y.lastAt||'')?x:y);
  const lose=win===x?y:x;
  return{...win,photos:mergePhotos(win.photos,lose.photos)};
}

function parseStore(raw){
  try{
    const st=typeof raw==='string'?JSON.parse(raw||'null'):raw;
    if(!st||!Array.isArray(st.rows))return null;
    st.removed=normalizeRemoved(st.removed);
    st.rows=normalizeRows(st.rows,st.removed);
    st.history=normalizeHistory(st.history);
    return st;
  }catch(_){return null;}
}
function readStore(){return parseStore(grassStorage.getItem(storageKey()));}
function writeStore(st){
  if(readOnly)return;
  try{grassStorage.setItem(storageKey(),JSON.stringify(st));}catch(_){}
}

function mergeStates(a,b){
  if(!a)return b;
  if(!b)return a;
  const hist=new Map();
  for(const h of [...normalizeHistory(a.history),...normalizeHistory(b.history)])hist.set(String(h.id),h);
  const history=[...hist.values()].sort((x,y)=>String(y.at||'').localeCompare(String(x.at||'')));
  const newerShift=(a.shiftKey||'')>=(b.shiftKey||'')?a:b;
  const older=newerShift===a?b:a;
  const removed=normalizeRemoved([...(a.removed||[]),...(b.removed||[])]);
  const left=new Map(normalizeRows(newerShift.rows,removed).map(r=>[r.n,r]));
  const right=new Map(normalizeRows(older.rows,removed).map(r=>[r.n,r]));
  const nums=[...new Set([...left.keys(),...right.keys()])].sort((x,y)=>x-y);
  const rows=nums.map(n=>pickRow(left.get(n),right.get(n))).filter(r=>r&&rowAlive(r,removed));
  return{shiftKey:newerShift.shiftKey,shift:newerShift.shift,mode:newerShift.mode,rows,history,removed};
}

function rollIfNeeded(st){
  const meta=windowMeta();
  if(!meta)return st&&Array.isArray(st.rows)?{...st,removed:normalizeRemoved(st.removed),rows:normalizeRows(st.rows,st.removed),history:normalizeHistory(st.history)}:{shiftKey:'',shift:'',mode:'',rows:emptyRows(),history:[],removed:[]};
  const prev=st&&Array.isArray(st.rows)?st:null;
  if(prev&&prev.shiftKey===meta.shiftKey){
    prev.history=normalizeHistory(prev.history);
    prev.removed=normalizeRemoved(prev.removed);
    prev.rows=normalizeRows(prev.rows,prev.removed);
    return prev;
  }
  const fromShift=prev?.shift||'—';
  const removed=normalizeRemoved(prev?.removed);
  const rows=normalizeRows(prev?.rows,removed).map(p=>{
    const notReturned=!!(p.takenOk&&!p.givenOk&&!p.repair);
    const comment=p.comment||'';
    return{
      ...emptyRow(p.n),
      holder:notReturned?(p.holder||''):'',
      comment,commentLogged:comment,
      commentBy:p.commentBy||'',commentShift:p.commentShift||'',commentShiftKey:p.commentShiftKey||'',
      takenOk:notReturned,givenOk:false,repair:!!p.repair,
      carryFrom:notReturned?{name:(p.holder||'').trim()||'не указано',shift:fromShift}:null,
      lastAt:p.lastAt||'',
      rev:p.rev||0,
      photos:normalizePhotos(p.photos)
    };
  });
  const next={shiftKey:meta.shiftKey,shift:meta.shift,mode:meta.mode,rows,history:normalizeHistory(prev?.history),removed};
  writeStore(next);
  return next;
}

let state=rollIfNeeded(mergeStates(readStore(),null));
let painting=false;
let searchQ='';
let saveT=null;
let appendFor=0;
let filterMode='all';
const dirtyNums=new Set();

function stamp(st){return (st?.rows||[]).map(r=>`${r.n}:${r.rev||0}:${r.lastAt||''}:${(r.photos||[]).length}`).join('|')+'#'+(st?.history||[]).length+'#'+(st?.removed||[]).map(x=>x.n+':'+x.rev).join(',');}
function lostDirty(local,merged){
  const lost=[];
  for(const n of dirtyNums){
    const a=(local?.rows||[]).find(r=>r.n===n);
    const b=(merged?.rows||[]).find(r=>r.n===n);
    if(!a)continue;
    if(!b||b.rev>a.rev||(b.rev===a.rev&&(b.lastAt||'')>(a.lastAt||'')&&(b.holder!==a.holder||b.comment!==a.comment||!!b.repair!==!!a.repair||!!b.takenOk!==!!a.takenOk||!!b.givenOk!==!!a.givenOk)))lost.push(n);
  }
  return lost;
}
function warnLost(nums){
  if(!nums.length)return;
  toast?.(`Планшет ${nums.join(', ')} только что изменили на другом компьютере. Показана свежая запись.`);
}
function persist(){
  clearTimeout(saveT);
  const local=state;
  state=mergeStates(state,readStore())||state;
  warnLost(lostDirty(local,state));
  dirtyNums.clear();
  if(state.history.length>800)state.history=state.history.slice(0,800);
  writeStore(state);
  const again=readStore();
  if(again&&stamp(again)!==stamp(state)){
    state=mergeStates(state,again);
    writeStore(state);
  }
}
function queuePersist(){clearTimeout(saveT);saveT=setTimeout(persist,400);}
function touch(row){row.rev=(Number(row.rev)||0)+1;row.lastAt=new Date().toISOString();}

function reloadFromDb(){
  const local=state;
  const merged=mergeStates(state,readStore());
  const lost=lostDirty(local,merged);
  state=rollIfNeeded(merged);
  if(lost.length){dirtyNums.clear();warnLost(lost);}
}

function ensureShift(){
  const meta=windowMeta();
  if(state?.rows&&meta&&state.shiftKey&&state.shiftKey!==meta.shiftKey)state.rows.forEach(commitComment);
  const next=rollIfNeeded(state);
  if(next!==state){state=next;return true;}
  return false;
}

function rowOut(r){return !r.repair&&((r.takenOk&&!r.givenOk)||!!(r.carryFrom&&!r.givenOk));}
function warnWindow(at=new Date()){
  const m=windowMeta(at);
  if(!m?.end)return false;
  return (m.end-at)<=WARN_BEFORE_MIN*60000 && at<m.end;
}

window.grassTabletsOutstanding=function(){
  ensureShift();
  return state.rows.filter(rowOut).length;
};
window.grassTabletsOutstandingList=function(){
  ensureShift();
  return state.rows.filter(rowOut).map(r=>({n:r.n,holder:r.holder||r.carryFrom?.name||'—',comment:r.comment||''}));
};
window.grassTabletsWarnDue=function(){return warnWindow();};
window.grassTabletsOutstandingWarn=function(){return warnWindow()?grassTabletsOutstanding():0;};
window.grassTabletsExportData=function(){
  ensureShift();
  return{
    shift:shiftLabel(),
    rows:state.rows.map(r=>({
      n:r.n,holder:r.holder||'',status:r.repair?'ремонт':rowOut(r)?'на руках':r.givenOk?'сдан':'свободен',
      comment:r.comment||''
    })),
    history:normalizeHistory(state.history),
    outstanding:grassTabletsOutstandingList()
  };
};

function shiftLabel(){
  const m=windowMeta();
  if(!m)return '—';
  const day=m.start.toLocaleDateString('ru-RU',{day:'2-digit',month:'2-digit'});
  return `Смена ${m.shift} · ${m.mode} · ${day}`;
}
function statusText(r){
  if(r.repair)return 'в ремонте, не выдавать';
  if(r.givenOk)return `сдал ${r.holder||''}`.trim();
  if(r.takenOk)return `на руках: ${r.holder||'—'}`;
  return '';
}
function canEditComment(r){
  if(!r.comment)return true;
  const m=windowMeta();
  if(r.commentShiftKey&&m&&r.commentShiftKey!==m.shiftKey)return false;
  if(r.commentBy&&technologist&&r.commentBy!==technologist)return false;
  return true;
}
function esc(v){return String(v||'').replace(/&/g,'&amp;').replace(/"/g,'&quot;').replace(/</g,'&lt;');}

function rowHtml(r){
  const warn=warnWindow()&&rowOut(r);
  const issued=rowOut(r);
  const carry=r.carryFrom&&!r.givenOk?`Не сдан прошлой сменой (${esc(r.carryFrom.shift)}): ${esc(r.carryFrom.name)}`:'';
  const nameLock=r.takenOk&&!r.givenOk;
  const commentLock=!canEditComment(r);
  const q=searchQ;
  const textHit=!q||`${r.n} ${r.holder} ${r.comment}`.toLowerCase().includes(q);
  const filterHit=filterMode==='all'||(filterMode==='out'&&rowOut(r))||(filterMode==='repair'&&r.repair)||(filterMode==='note'&&!!r.comment);
  const hit=textHit&&filterHit;
  const status=statusText(r);
  const appending=commentLock&&appendFor===r.n;
  const lockHint=commentLock?`Замечание смены ${r.commentShift||'—'}, ${r.commentBy||''}. Можно дописать.`:'';
  return `<div class="tablets-row${issued?' tablets-row-issued':''}${warn?' tablets-row-warn':''}${r.repair?' tablets-row-repair':''}${hit?'':' tablets-row-hide'}" data-tablet="${r.n}" title="${esc(status||lockHint)}">
    <span class="tablets-col-num"><span class="tablets-num-badge">${r.n}</span></span>
    <label class="tablets-col-name"><input type="text" class="tablets-input" data-field="holder" autocomplete="off" maxlength="80" placeholder="Фамилия И.О." value="${esc(r.holder)}" ${readOnly||nameLock||r.repair?'readonly':''} aria-label="Планшет ${r.n}, фамилия"></label>
    <span class="tablets-col-btns">
      <button type="button" class="tablets-btn tablets-btn-take${r.takenOk&&!r.givenOk?' is-on':''}" data-act="take" ${readOnly||r.repair||(r.takenOk&&!r.givenOk)?'disabled':''}>Принял</button>
      <button type="button" class="tablets-btn tablets-btn-give${r.givenOk?' is-on':''}" data-act="give" ${readOnly||!rowOut(r)?'disabled':''}>Сдал</button>
      <button type="button" class="tablets-btn tablets-btn-hist" data-act="hist">История</button>
      <button type="button" class="tablets-btn tablets-btn-repair${r.repair?' is-on':''}" data-act="repair" ${readOnly?'disabled':''}>${r.repair?'С ремонта':'В ремонт'}</button>
      <button type="button" class="tablets-btn" data-act="photo" ${readOnly?'disabled':''} title="Прикрепить фото">${(r.photos||[]).length?'Фото '+(r.photos||[]).length:'Фото'}</button>
      <button type="button" class="tablets-btn tablets-btn-remove" data-act="remove" ${readOnly?'disabled':''} title="Убрать планшет из списка">Убрать</button>
    </span>
    <label class="tablets-col-comment">
      ${appending
        ? `<span class="tablets-append-row"><input type="text" class="tablets-input" data-field="append" maxlength="200" placeholder="Дописать к: ${esc(r.comment)}" ${readOnly?'readonly':''}><button type="button" class="tablets-btn" data-act="append" ${readOnly?'disabled':''}>Дописать</button></span>`
        : `<span class="tablets-comment-line"><input type="text" class="tablets-input tablets-comment" data-field="comment" maxlength="200" placeholder="Замечание" value="${esc(r.comment)}" ${readOnly||commentLock?'readonly':''} aria-label="Планшет ${r.n}, комментарий" title="${esc(lockHint||r.comment)}">${commentLock?`<button type="button" class="tablets-btn tablets-btn-append" data-act="append-open" ${readOnly?'disabled':''} title="${esc(lockHint)}">＋</button>`:''}</span>`}
      ${carry?`<span class="tablets-carry-warn">${carry}</span>`:''}
    </label>
  </div>`;
}

function paintChrome(){
  const count=$('tabletsCountLabel');
  if(count){
    const n=state.rows.length;
    const word=n%10===1&&n%100!==11?'планшет':(n%10>=2&&n%10<=4&&(n%100<12||n%100>14)?'планшета':'планшетов');
    count.textContent=`${n} ${word} на площадке`;
  }
  const addNum=$('tabletsNewNum');
  if(addNum&&document.activeElement!==addNum&&!addNum.value)addNum.value=String(nextTabletNum(state.rows));
  const addBtn=$('tabletsAdd');
  if(addBtn)addBtn.disabled=!!readOnly;
  if(addNum)addNum.disabled=!!readOnly;
  $('tabletsFilters')?.querySelectorAll('[data-filter]').forEach(btn=>btn.classList.toggle('is-on',btn.dataset.filter===filterMode));
  const head=$('tabletsShiftLabel');
  if(head)head.textContent=shiftLabel();
  const warn=$('tabletsShiftWarn');
  const n=state.rows.filter(rowOut).length;
  const due=warnWindow();
  if(warn){
    warn.hidden=!(due&&n);
    warn.textContent=due&&n?`До конца смены меньше ${WARN_BEFORE_MIN} мин. Не сдано планшетов: ${n}.`:'';
  }
}

function renderTablets(force){
  const box=$('tabletsList');
  if(!box)return;
  const rolled=ensureShift();
  paintChrome();
  const active=document.activeElement;
  const typing=active&&box.contains(active)&&active.matches('input.tablets-input');
  if(!force&&!rolled&&box.querySelector('.tablets-row')&&typing)return;
  painting=true;
  box.innerHTML=state.rows.map(rowHtml).join('');
  painting=false;
}

function rowByNum(n){return state.rows.find(x=>x.n===n);}
function refreshUi(){
  persist();
  paintChrome();
  updateNavBadge();
  if(typeof window.grassRenderHandoverUi==='function')window.grassRenderHandoverUi();
}

function addHistory(n,action,extra){
  state.history=normalizeHistory(state.history);
  const m=windowMeta();
  state.history.unshift({
    id:crypto.randomUUID(),n,at:new Date().toISOString(),
    shift:m?.shift||shift||'—',author:technologist||'—',osUser:currentOsUser(),
    holder:extra?.holder||'',action,comment:extra?.comment||'',prev:extra?.prev||'',
    photo:extra?.photo||'',photoName:extra?.photoName||''
  });
}

function commitComment(row){
  clearTimeout(saveT);
  if(!row||!canEditComment(row))return;
  const next=String(row.comment||'').trim();
  const prev=String(row.commentLogged||'').trim();
  if(next===prev)return;
  const m=windowMeta();
  row.comment=next;row.commentLogged=next;
  row.commentBy=technologist||'';
  row.commentShift=m?.shift||shift||'';
  row.commentShiftKey=m?.shiftKey||'';
  touch(row);
  dirtyNums.add(row.n);
  addHistory(row.n,next?(prev?'Комментарий исправлен':'Комментарий'):'Комментарий очищен',{comment:next,prev,holder:row.holder});
  persist();
}

function appendComment(n,rowEl){
  if(readOnly)return;
  const row=rowByNum(n);if(!row)return;
  const inp=rowEl?.querySelector('[data-field="append"]');
  const add=(inp?.value||'').trim();
  if(!add){inp?.focus();return;}
  const prev=row.comment||'';
  row.comment=(prev?prev+'; ':'')+add;
  appendFor=0;
  row.commentLogged=row.comment;
  const m=windowMeta();
  row.commentBy=technologist||'';
  row.commentShift=m?.shift||shift||'';
  row.commentShiftKey=m?.shiftKey||'';
  touch(row);
  dirtyNums.add(n);
  addHistory(n,'Комментарий дописан',{comment:add,prev,holder:row.holder});
  refreshUi();
  renderTablets(true);
}

function takeTablet(n,rowEl){
  if(readOnly)return;
  const row=rowByNum(n);if(!row||row.repair)return;
  const inp=rowEl?.querySelector('[data-field="holder"]');
  const name=(inp?.value||row.holder||'').trim();
  if(!name){toast?.('Сначала впишите фамилию, кому выдаёте планшет.');inp?.focus();return;}
  row.holder=name.slice(0,80);
  row.takenOk=true;row.givenOk=false;row.carryFrom=null;
  touch(row);
  dirtyNums.add(n);
  addHistory(n,'Принял',{holder:row.holder,comment:row.comment});
  refreshUi();
  renderTablets(true);
}
function giveTablet(n){
  if(readOnly)return;
  const row=rowByNum(n);if(!row||!rowOut(row))return;
  row.givenOk=true;row.takenOk=true;row.carryFrom=null;
  touch(row);
  dirtyNums.add(n);
  addHistory(n,'Сдал',{holder:row.holder,comment:row.comment});
  refreshUi();
  renderTablets(true);
}
function addTablet(){
  if(readOnly)return;
  const inp=$('tabletsNewNum');
  const n=Number(String(inp?.value||'').trim());
  if(!Number.isInteger(n)||n<1||n>MAX_TABLET_NUM){toast?.('Укажите номер планшета от 1 до 999.');inp?.focus();return;}
  if(rowByNum(n)){toast?.(`Планшет ${n} уже есть в списке.`);inp?.focus();return;}
  ensureShift();
  const row=emptyRow(n);
  const tomb=(state.removed||[]).find(x=>x.n===n);
  if(tomb)row.rev=tomb.rev;
  state.removed=normalizeRemoved(state.removed).filter(x=>x.n!==n);
  touch(row);
  state.rows.push(row);
  state.rows.sort((a,b)=>a.n-b.n);
  addHistory(n,'Планшет добавлен',{});
  if(inp)inp.value=String(nextTabletNum(state.rows));
  refreshUi();
  renderTablets(true);
  toast?.(`Планшет ${n} добавлен.`);
}
async function removeTablet(n){
  if(readOnly)return;
  const row=rowByNum(n);if(!row)return;
  if(rowOut(row)){toast?.('Сначала отметьте «Сдал»: планшет ещё на руках.');return;}
  const ok=typeof askDialog==='function'
    ?await askDialog({title:`Убрать планшет ${n}?`,text:'Строка пропадёт из списка. История этого планшета сохранится.',ok:'Убрать',cancel:'Отмена',danger:true})
    :true;
  if(!ok)return;
  touch(row);
  state.removed=normalizeRemoved(state.removed).filter(x=>x.n!==n);
  state.removed.push({n,rev:row.rev,lastAt:row.lastAt});
  state.rows=state.rows.filter(x=>x.n!==n);
  addHistory(n,'Планшет убран',{holder:row.holder,comment:row.comment});
  refreshUi();
  renderTablets(true);
  toast?.(`Планшет ${n} убран из списка.`);
}
async function addPhoto(n){
  if(readOnly)return;
  const row=rowByNum(n);if(!row)return;
  const api=window.grassAttachments;
  if(!api){toast?.('Фото можно прикрепить только в программе.');return;}
  let result;
  try{result=await api.add('tablet-'+n);}catch(_){toast?.('Не удалось прикрепить фото.');return;}
  if(!result?.ok){toast?.(result?.error||'Не удалось прикрепить фото.');return;}
  const images=(result.items||[]).filter(x=>isPhotoName(x.name));
  const skipped=(result.items||[]).filter(x=>!isPhotoName(x.name));
  if(!images.length){toast?.(skipped.length?'Нужен файл фото: JPG, PNG, WEBP или GIF.':'Фото не выбрано.');return;}
  const live=rowByNum(n);if(!live)return;
  live.photos=[...normalizePhotos(live.photos),...images.map(x=>({id:x.id,name:x.name,stored:x.stored,size:x.size,addedAt:x.addedAt}))];
  touch(live);
  dirtyNums.add(n);
  addHistory(n,'Фото',{holder:live.holder,comment:images.map(x=>x.name).join(', '),photo:images[0].stored,photoName:images[0].name});
  refreshUi();
  renderTablets(true);
  if(skipped.length)toast?.('Прикреплены только фото. Остальные файлы пропущены.');
}
function toggleRepair(n){
  if(readOnly)return;
  const row=rowByNum(n);if(!row)return;
  if(!row.repair){
    row.repair=true;
    row.takenOk=false;
    row.givenOk=false;
    row.carryFrom=null;
  }else{
    row.repair=false;
  }
  touch(row);
  dirtyNums.add(n);
  addHistory(n,row.repair?'В ремонт':'С ремонта',{holder:row.holder,comment:row.comment});
  refreshUi();
  renderTablets(true);
}

function fmtHistAt(iso){
  const d=new Date(iso);
  if(isNaN(d))return '—';
  return d.toLocaleString('ru-RU',{day:'2-digit',month:'2-digit',year:'numeric',hour:'2-digit',minute:'2-digit'});
}
function openHistory(n){
  const dlg=$('tabletHistDlg'),list=$('tabletHistList'),title=$('tabletHistTitle');
  if(!dlg||!list)return;
  if(title)title.textContent=`История планшета ${n}`;
  commitComment(rowByNum(n));
  const onlyNotes=$('tabletHistNotesOnly')?.checked;
  let items=normalizeHistory(state.history).filter(x=>Number(x.n)===Number(n));
  if(onlyNotes)items=items.filter(x=>/Комментарий/.test(x.action));
  list.innerHTML=items.length?items.map(x=>{
    const who=/Комментарий|Фото/.test(x.action)?x.author:(x.holder||x.author);
    const acc=x.osUser?` · учётка ${esc(x.osUser)}`:'';
    const note=x.comment?`<div class="tablet-hist-note">${esc(x.comment)}</div>`:'';
    const was=x.prev?`<div class="tablet-hist-prev">Было: ${esc(x.prev)}</div>`:'';
    const photo=x.photo?`<button type="button" class="tablets-btn" data-open-photo="${esc(x.photo)}">Открыть фото</button>`:'';
    return `<article class="tablet-hist-item"><div class="tablet-hist-meta">${esc(fmtHistAt(x.at))} · смена ${esc(x.shift)} · ${esc(who)}${acc}</div><b>${esc(x.action)}</b>${note}${was}${photo}</article>`;
  }).join(''):'<p class="muted">Записей пока нет.</p>';
  if(!dlg.open)dlg.showModal();
}

function bindList(){
  const box=$('tabletsList');
  if(!box||box.dataset.bound)return;
  box.dataset.bound='1';
  box.addEventListener('click',e=>{
    if(painting)return;
    const btn=e.target.closest('[data-act]');
    if(!btn)return;
    const row=btn.closest('.tablets-row');
    if(!row)return;
    const n=Number(row.dataset.tablet);
    if(btn.dataset.act==='take')takeTablet(n,row);
    if(btn.dataset.act==='give')giveTablet(n);
    if(btn.dataset.act==='hist')openHistory(n);
    if(btn.dataset.act==='repair')toggleRepair(n);
    if(btn.dataset.act==='photo')addPhoto(n);
    if(btn.dataset.act==='remove')removeTablet(n);
    if(btn.dataset.act==='append-open'){appendFor=n;renderTablets(true);rowByNum(n)&&$('tabletsList')?.querySelector(`[data-tablet="${n}"] [data-field="append"]`)?.focus();}
    if(btn.dataset.act==='append')appendComment(n,row);
  });
  box.addEventListener('input',e=>{
    if(painting)return;
    const inp=e.target.closest('.tablets-input[data-field]');
    if(!inp||inp.dataset.field==='append')return;
    const rowEl=inp.closest('.tablets-row');
    if(!rowEl)return;
    const row=rowByNum(Number(rowEl.dataset.tablet));
    if(!row)return;
    if(inp.dataset.field==='comment'&&!canEditComment(row))return;
    row[inp.dataset.field]=inp.value.slice(0,inp.dataset.field==='comment'?200:80);
    touch(row);
    dirtyNums.add(row.n);
    queuePersist();
  });
  box.addEventListener('focusout',e=>{
    const inp=e.target.closest('.tablets-input[data-field="comment"]');
    if(!inp)return;
    const rowEl=inp.closest('.tablets-row');
    if(!rowEl)return;
    commitComment(rowByNum(Number(rowEl.dataset.tablet)));
  });
}

function updateNavBadge(){
  const n=grassTabletsOutstandingWarn();
  const b=$('navTabletsBadge');
  if(b){b.hidden=!n;b.textContent=String(n);}
}

function maybeWarnPopup(){
  if(!warnWindow())return;
  const list=grassTabletsOutstandingList();
  if(!list.length)return;
  const m=windowMeta();
  const key=`grass_tablets_warn|${currentSite()}|${m?.shiftKey||''}`;
  try{if(localStorage.getItem(key)==='1')return;localStorage.setItem(key,'1');}catch(_){}
  const text=list.map(x=>`№${x.n} — ${x.holder}`).join(', ');
  toast?.(`Не сданы планшеты: ${text}`);
  try{window.grassNotify?.show('Планшеты не сданы',text)?.catch?.(()=>{});}catch(_){}
}

document.querySelector('nav [data-screen="tablets"]')?.addEventListener('click',()=>{reloadFromDb();renderTablets(true);});
$('tabletHistClose')?.addEventListener('click',()=>$('tabletHistDlg')?.close());
$('tabletHistNotesOnly')?.addEventListener('change',()=>{
  const n=Number(($('tabletHistTitle')?.textContent||'').replace(/\D/g,''));
  if(n)openHistory(n);
});
$('tabletsSearch')?.addEventListener('input',()=>{
  searchQ=($('tabletsSearch').value||'').trim().toLowerCase();
  renderTablets(true);
});
$('tabletsAdd')?.addEventListener('click',addTablet);
$('tabletsNewNum')?.addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();addTablet();}});
$('tabletsFilters')?.addEventListener('click',e=>{
  const btn=e.target.closest('[data-filter]');
  if(!btn)return;
  filterMode=btn.dataset.filter||'all';
  renderTablets(true);
});
$('tabletHistList')?.addEventListener('click',e=>{
  const btn=e.target.closest('[data-open-photo]');
  if(!btn)return;
  window.grassAttachments?.open(btn.dataset.openPhoto)?.then(r=>{if(r&&!r.ok)toast?.(r.error||'Не удалось открыть фото.');}).catch(()=>toast?.('Не удалось открыть фото.'));
});

bindList();
if(typeof settingsReloadHooks!=='undefined')settingsReloadHooks.push(()=>{reloadFromDb();updateNavBadge();if($('screen-tablets')?.classList.contains('active'))renderTablets(true);});
function tickTablets(){
  const rolled=ensureShift();
  updateNavBadge();
  paintChrome();
  maybeWarnPopup();
  if($('screen-tablets')?.classList.contains('active'))renderTablets(rolled);
}
window.grassTabletsTick=tickTablets;
renderHooks.push(tickTablets);
summaryHooks.push(()=>{
  const box=$('shiftSummaryTabletsBox'),list=$('shiftSummaryTablets');
  if(!box||!list)return;
  const rows=grassTabletsOutstandingList();
  const notes=state.rows.filter(r=>r.comment);
  box.hidden=!rows.length&&!notes.length;
  list.innerHTML=[
    rows.length?`<div class="shift-summary-tablets-out"><b>На руках:</b> ${rows.map(x=>`№${x.n} — ${esc(x.holder)}`).join('; ')}</div>`:'<div>Все планшеты сданы.</div>',
    ...notes.map(r=>`<div>№${r.n}: ${esc(r.comment)}</div>`)
  ].join('');
});
window.grassRenderTablets=()=>renderTablets(true);
renderTablets(true);
updateNavBadge();
if(typeof window.grassRenderHandoverUi==='function')window.grassRenderHandoverUi();
})();
