// GRASS — экран «Здоровье системы» (1.7.13): только администратор в терминале; сводка, бэкапы.
(function(){
'use strict';
const $=id=>document.getElementById(id);
let appAdmin=false;
let healthAccess=false;

function fmtDt(v){
  if(!v)return '—';
  const d=new Date(v);
  return Number.isNaN(d.getTime())?'—':d.toLocaleString('ru-RU');
}

function canAccessHealth(info){
  if(!info)return true;
  return true;
}

function modeSnapshot(){
  try{const m=grassStorage.mode?.()||{};return{shared:!!m.shared,adminsEnforced:!!m.adminsEnforced,admin:!!m.admin,osUser:m.osUser||''};}
  catch(_){return{shared:false,adminsEnforced:false,admin:true,osUser:''};}
}

function applyNavAccess(info){
  healthAccess=canAccessHealth(info);
  document.querySelectorAll('.health-nav-only').forEach(el=>{
    if(healthAccess){el.hidden=false;el.classList.remove('health-nav-only-off');}
    else{el.hidden=true;el.classList.add('health-nav-only-off');}
  });
  const navBtn=$('navHealthBtn');
  if(!healthAccess){
    if($('screen-health')?.classList.contains('active')){
      document.querySelector('nav [data-screen="tasks"]')?.click();
    }
    navHealthBadge(null);
    return;
  }
  if(navBtn&&$('navHealthBadge')&&!$('navHealthBadge').hidden)navBtn.appendChild($('navHealthBadge'));
}

function applyAdminUi(info){
  appAdmin=!!(info&&info.admin);
  if(!healthAccess)return;
  document.querySelectorAll('.admin-only').forEach(el=>{
    if(appAdmin){el.hidden=false;el.classList.remove('health-hidden-admin');}
    else{el.hidden=true;el.classList.add('health-hidden-admin');}
  });
  const hint=$('healthAdminHint');
  if(hint){
    if(!info?.shared)hint.textContent='Личная база: вы видите состояние и можете создать копию. Восстановление — на этом компьютере доступно вам.';
    else if(info.adminsEnforced){
      hint.textContent=appAdmin?`Вы администратор программы (учётка ${info.osUser||'—'}). Можно восстанавливать базу и настраивать зеркало.`
        :`Технолог: смотрите статус и «Создать копию». Восстановление и зеркало — администратор (${(info.configAdmins||[]).join(', ')||'grass-config.json'}). При красном баннере — сообщите администратору. Учётка: ${info.osUser||'—'}.`;
    }else hint.textContent='Общая база без списка admins: восстановление доступно всем технологам — будьте осторожны.';
  }
  const sub=$('healthSubtitle');
  if(sub&&!appAdmin&&info?.adminsEnforced)sub.textContent='Статус базы и копий. Опасные действия выполняет только администратор.';
  else if(sub)sub.textContent='База, резервные копии и общий режим. Должна всегда быть рабочая копия для восстановления.';
  if($('dbInfoAdminRole'))$('dbInfoAdminRole').textContent=info?.adminsEnforced?(appAdmin?'Администратор':'Технолог'):'Личный режим';
  if($('dbInfoOsUser'))$('dbInfoOsUser').textContent=info?.osUser||'—';
  if($('dbInfoConfigPath'))$('dbInfoConfigPath').textContent=info?.configPath||'—';
  if($('dbInfoFreeDisk'))$('dbInfoFreeDisk').textContent=info?.freeDiskMb!=null?`${info.freeDiskMb} МБ`:'—';
  if($('dbInfoHealthAt'))$('dbInfoHealthAt').textContent=fmtDt(info?.health?.at);
}

function navHealthBadge(health){
  const badge=$('navHealthBadge');
  const navBtn=$('navHealthBtn');
  if(!badge||!navBtn||!healthAccess)return;
  const bad=health&&health.ok===false;
  badge.hidden=!bad;
  badge.textContent=bad?'!':'';
  badge.title=bad?(health.problems||[]).join('\n'):'';
}

function sessionCheckDetail(info){
  if(!info?.shared)return '1 · этот компьютер';
  const n=Array.isArray(info.sessions)?info.sessions.length:0;
  return n?`${n} открыто`:'1 · только вы';
}

function renderChecks(info, health){
  const box=$('healthChecks');
  if(!box)return;
  const h=health||info?.health||{};
  const bc=info?.backupCheck;
  const backupAt=info?.lastBackup;
  const rows=[
    {key:'db',title:'База данных',ok:!((h.problems||[]).some(p=>/баз|поврежд/i.test(p))),detail:'quick_check SQLite'},
    {key:'disk',title:'Место на диске',ok:info?.freeDiskMb==null||info.freeDiskMb>=500,detail:info?.freeDiskMb!=null?`Свободно ${info.freeDiskMb} МБ`:'—'},
    {key:'backup-age',title:'Свежая копия',ok:backupAt&&((Date.now()-new Date(backupAt).getTime())/86400000)<=3,detail:backupAt?`Последняя: ${fmtDt(backupAt)}`:'Копий ещё нет'},
    {key:'backup-int',title:'Целостность копии',ok:!bc||bc.ok!==false,detail:bc&&bc.file?(bc.ok?`✓ ${bc.file}`:`⚠ ${bc.error}`):'Проверка ещё не выполнялась'},
    {key:'mirror',title:'Вторая папка',ok:!info?.mirrorDir||info?.mirror?.ok!==false,detail:info?.mirrorDir||(info?.mirrorFromConfig?'из grass-config':'не задана')},
    {key:'shared',title:'Сейчас работают',ok:true,detail:sessionCheckDetail(info)}
  ];
  box.innerHTML=rows.map(r=>`<article class="health-check ${r.ok?'ok':'bad'}" data-check="${r.key}"><b>${r.title}</b><span>${r.detail}</span></article>`).join('');
}

function renderBanner(health){
  if(!healthAccess)return;
  const banner=$('healthBanner'),title=$('healthBannerTitle'),text=$('healthBannerText');
  if(!banner||!title)return;
  const h=health||{};
  const ok=h.ok!==false;
  banner.classList.toggle('health-ok',ok);
  banner.classList.toggle('health-bad',!ok);
  title.textContent=ok?'Всё в норме':'Нужно внимание';
  text.textContent=ok?'Резервная копия и база соответствуют правилам.':((h.problems||[]).join(' · ')||'Есть проблемы — см. критерии ниже.');
  navHealthBadge(h);
  if(typeof showHealthBar==='function')showHealthBar(h);
}

function buildReport(info){
  const lines=[
    'GRASS — Передача смены · отчёт здоровья',
    `Дата: ${new Date().toLocaleString('ru-RU')}`,
    `Версия: ${info?.version||'—'} · схема БД: ${info?.schemaVersion??'—'}`,
    `Режим: ${info?.shared?'общая база':'личная'} · учётка: ${info?.osUser||'—'} · админ: ${info?.admin?'да':'нет'}`,
    `База: ${info?.path||'—'} (${info?.size||0} байт)`,
    `Последний бэкап: ${fmtDt(info?.lastBackup)} · копий: ${info?.backups??'—'}`,
    `Свободно на диске: ${info?.freeDiskMb!=null?info.freeDiskMb+' МБ':'—'}`,
    `Проверка копии: ${info?.backupCheck?JSON.stringify(info.backupCheck):'—'}`,
    `Здоровье: ${info?.health?.ok===false?'ПРОБЛЕМЫ':'OK'}`,
    ...((info?.health?.problems)||[]).map(p=>`  - ${p}`)
  ];
  if(info?.shared&&Array.isArray(info.sessions)&&info.sessions.length){
    lines.push('Сессии:');
    info.sessions.forEach(s=>lines.push(`  - ${s.technologist||'?'} (${s.osUser||'?'})`));
  }
  return lines.join('\n');
}

async function refreshHealthUi(infoOptional){
  let info=infoOptional;
  if(!info){
    try{info=await window.grassAdmin?.getDatabaseInfo?.();}catch(_){info=null;}
  }
  if(!info?.ok)return;
  applyNavAccess(info);
  if(!healthAccess)return;
  applyAdminUi(info);
  renderChecks(info,info.health);
  renderBanner(info.health);
}

window.grassHealthAfterRefresh=function(info){
  refreshHealthUi(info);
};

window.grassOpenHealthScreen=function(){
  if(typeof window.grassCanOpenHealthScreen==='function'&&!window.grassCanOpenHealthScreen())return;
  document.querySelector('nav [data-screen="health"]')?.click();
};

$('checkHealthNowBtn')?.addEventListener('click',async()=>{
  const btn=$('checkHealthNowBtn');
  if(btn)btn.disabled=true;
  try{
    const r=grassStorage.checkHealthNow?.();
    if(r?.info)await refreshHealthUi(r.info);
    else if(r?.health)renderBanner(r.health);
    if(r?.backupCheck&&typeof fillBackupCheck==='function')fillBackupCheck(r.backupCheck);
  }catch(e){toast?.(String(e?.message||e));}
  finally{if(btn)btn.disabled=false;}
});

$('copyHealthReportBtn')?.addEventListener('click',async()=>{
  try{
    const info=await window.grassAdmin?.getDatabaseInfo?.();
    const text=buildReport(info);
    if(navigator.clipboard?.writeText)await navigator.clipboard.writeText(text);
    else{const ta=document.createElement('textarea');ta.value=text;document.body.appendChild(ta);ta.select();document.execCommand('copy');ta.remove();}
    toast?.('Отчёт скопирован в буфер обмена.');
  }catch(e){toast?.('Не удалось скопировать: '+(e?.message||e));}
});

$('goHealthBtn')?.addEventListener('click',()=>window.grassOpenHealthScreen());

document.querySelectorAll('nav button').forEach(b=>{
  if(b.dataset.screen!=='health')return;
  b.addEventListener('click',()=>{
    if(!healthAccess)return;
    window.grassHealthRefresh?.();
    refreshHealthUi();
  });
});

applyNavAccess(modeSnapshot());
refreshHealthUi();
window.grassSyncHealthNav=function(){applyNavAccess(modeSnapshot());};
})();