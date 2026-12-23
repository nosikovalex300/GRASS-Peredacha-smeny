// 1.7.3+: проверка базы, места на диске и свежести резервных копий.
'use strict';

const path = require('path');
const fs = require('fs');

function attach(rt) {
  rt.diskFreeMb = function diskFreeMb(dir) {
    try {
      const st = fs.statfsSync(dir || path.dirname(rt.databasePath));
      return Math.floor(Number(st.bavail) * Number(st.bsize) / 1048576);
    } catch (_) { return null; }
  };

  rt.lastBackupAtIso = function lastBackupAtIso() {
    if (!rt.database) return null;
    const backupsList = rt.listDatabaseBackups();
    const lastBackup = rt.database.prepare('SELECT created_at FROM backup_log ORDER BY created_at DESC LIMIT 1').get();
    const latestFileBackup = backupsList[0]?.createdAt || null;
    const logBackupAt = lastBackup?.created_at || null;
    if (logBackupAt && latestFileBackup) {
      return new Date(logBackupAt) >= new Date(latestFileBackup) ? logBackupAt : latestFileBackup;
    }
    return logBackupAt || latestFileBackup || null;
  };

  rt.checkDatabaseHealth = function checkDatabaseHealth() {
    const problems = [];
    try {
      const rows = rt.database.prepare('PRAGMA quick_check').all().map(r => String(Object.values(r)[0]));
      if (!(rows.length === 1 && rows[0] === 'ok')) problems.push(`Проверка нашла повреждения в файле базы (${rows.filter(r => !/^\*\*\*/.test(r)).length || rows.length} ош.). Восстановите базу из резервной копии.`);
    } catch (error) {
      problems.push(`Проверка базы не прошла: ${error.message}`);
    }
    const freeMb = rt.diskFreeMb(path.dirname(rt.databasePath));
    if (freeMb != null && freeMb < rt.MIN_FREE_MB) problems.push(`Мало места на диске с базой: свободно ${freeMb} МБ`);
    const bc = rt.backupCheckState();
    if (bc && bc.ok === false) problems.push(`Последняя резервная копия ${bc.file} не годится для восстановления (${bc.error}). Сделайте новую: Здоровье → Создать копию.`);
    const backupAt = rt.lastBackupAtIso();
    if (!backupAt) problems.push('Резервных копий ещё нет. Создайте копию на экране «Здоровье» — без неё восстановление невозможно.');
    else {
      const ageDays = (Date.now() - new Date(backupAt).getTime()) / 86400000;
      if (ageDays > rt.BACKUP_STALE_DAYS) problems.push(`Последняя резервная копия старше ${rt.BACKUP_STALE_DAYS} дн. (${new Date(backupAt).toLocaleString('ru-RU')}). Создайте свежую копию.`);
    }
    rt.healthState = { ok: !problems.length, problems, at: new Date().toISOString() };
    if (problems.length) console.warn('GRASS health:', problems.join(' | '));
    return rt.healthState;
  };
}

module.exports = { attach };