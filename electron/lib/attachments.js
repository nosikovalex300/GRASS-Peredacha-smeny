// Вложения к задачам: копирование в папку данных, IPC, уборка сирот и архивных файлов.
'use strict';

const path = require('path');
const fs = require('fs');
const crypto = require('crypto');

const BLOCKED_ATTACH_EXT = new Set([
  'exe', 'com', 'bat', 'cmd', 'scr', 'pif', 'cpl', 'msi', 'msp', 'mst', 'msc', 'dll', 'sys', 'ocx', 'drv',
  'js', 'jse', 'vbs', 'vbe', 'vb', 'wsf', 'wsh', 'wsc', 'hta', 'sct', 'ps1', 'ps1xml', 'ps2', 'psc1', 'psm1', 'psd1', 'msh', 'mshxml',
  'lnk', 'url', 'scf', 'inf', 'reg', 'jar', 'jnlp', 'application', 'appref-ms', 'gadget', 'chm', 'hlp', 'settingcontent-ms', 'library-ms', 'diagcab', 'xll', 'xbap', 'appx', 'appxbundle', 'msix', 'msixbundle',
  'docm', 'dotm', 'xlsm', 'xltm', 'xlam', 'xla', 'pptm', 'potm', 'ppam', 'ppsm', 'sldm',
  'iso', 'img', 'vhd', 'vhdx'
]);
const REMOVED_KEEP_DAYS = 30;

function safeFileName(name) {
  const base = path.basename(String(name || 'файл'));
  let clean = base.replace(/[\\/:*?"<>|\u0000-\u001f]/g, '_').replace(/\s+/g, ' ').trim();
  if (!clean || clean === '.' || clean === '..') clean = 'файл';
  if (clean.length > 120) {
    const ext = path.extname(clean).slice(0, 12);
    clean = clean.slice(0, 120 - ext.length) + ext;
  }
  return clean;
}

function attachmentBlocked(name) {
  const base = path.basename(String(name || '')).toLowerCase().replace(/[.\s]+$/, '');
  const ext = path.extname(base).slice(1);
  return BLOCKED_ATTACH_EXT.has(ext) ? ext : '';
}

function validTaskId(id) { return typeof id === 'string' && /^[A-Za-z0-9_-]{1,80}$/.test(id); }

function folderSize(dir) {
  let bytes = 0; let files = 0;
  if (!fs.existsSync(dir)) return { bytes, files };
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    try {
      if (entry.isDirectory()) { const sub = folderSize(full); bytes += sub.bytes; files += sub.files; }
      else if (entry.isFile()) { bytes += fs.statSync(full).size; files++; }
    } catch (_) {}
  }
  return { bytes, files };
}

function attach(rt) {
  rt.attachmentFullPath = function attachmentFullPath(stored) {
    if (typeof stored !== 'string' || !stored) return null;
    const full = path.resolve(rt.attachmentsDir, stored);
    const base = path.resolve(rt.attachmentsDir) + path.sep;
    return full.startsWith(base) ? full : null;
  };

  rt.copyAttachments = function copyAttachments(taskId, filePaths) {
    const items = []; const skipped = [];
    const rel = path.join(rt.normalizeSite(rt.activeSite), taskId);
    const dir = path.join(rt.attachmentsDir, rel);
    for (const src of filePaths || []) {
      const name = safeFileName(src);
      const bad = attachmentBlocked(src) || attachmentBlocked(name);
      if (bad) { skipped.push({ name, reason: `файлы .${bad} прикреплять нельзя — они могут быть опасны`, blocked: true }); continue; }
      try {
        const st = fs.statSync(src);
        if (!st.isFile()) { skipped.push({ name, reason: 'это не файл' }); continue; }
        if (st.size > rt.ATTACHMENT_MAX_BYTES) { skipped.push({ name, reason: 'больше 100 МБ' }); continue; }
        fs.mkdirSync(dir, { recursive: true });
        const id = crypto.randomUUID();
        const storedName = `${id.slice(0, 8)}__${name}`;
        fs.copyFileSync(src, path.join(dir, storedName));
        items.push({ id, name, size: st.size, stored: path.join(rel, storedName).split(path.sep).join('/'), addedAt: new Date().toISOString() });
      } catch (error) {
        skipped.push({ name, reason: error.code === 'ENOENT' ? 'файл не найден' : 'не удалось скопировать' });
      }
    }
    return { ok: true, items, skipped };
  };

  function tabletPhotoFolders() {
    const ids = [];
    try {
      const rows = rt.database.prepare("SELECT value FROM settings WHERE key LIKE '%grass_tablets_v01|%'").all();
      for (const row of rows) {
        let st = null;
        try { st = JSON.parse(row.value || 'null'); } catch (_) { st = null; }
        for (const item of [...(st?.rows || []), ...(st?.history || [])]) {
          const n = Number(item?.n);
          if (Number.isInteger(n) && n >= 1) ids.push('tablet-' + n);
        }
      }
    } catch (error) {
      console.warn('GRASS tablet photo folders skipped:', error?.message || error);
    }
    return ids;
  }

  rt.cleanupOrphanAttachments = function cleanupOrphanAttachments(maxAgeMs = 24 * 3600 * 1000) {
    let removed = 0;
    if (!rt.attachmentsDir || !fs.existsSync(rt.attachmentsDir)) return removed;
    const known = new Set([
      ...rt.database.prepare('SELECT id FROM tasks').all().map(r => r.id),
      ...rt.database.prepare('SELECT task_id FROM stats_archive').all().map(r => r.task_id),
      ...rt.database.prepare('SELECT DISTINCT task_id FROM task_history').all().map(r => r.task_id),
      ...tabletPhotoFolders()
    ]);
    for (const site of fs.readdirSync(rt.attachmentsDir)) {
      const siteDir = path.join(rt.attachmentsDir, site);
      if (!fs.statSync(siteDir).isDirectory()) continue;
      for (const taskId of fs.readdirSync(siteDir)) {
        const dir = path.join(siteDir, taskId);
        try {
          if (known.has(taskId) || !fs.statSync(dir).isDirectory()) continue;
          if (Date.now() - fs.statSync(dir).mtimeMs < maxAgeMs) continue;
          fs.rmSync(dir, { recursive: true, force: true });
          removed++;
        } catch (error) {
          console.warn('GRASS attachment cleanup skipped:', dir, error?.message || error);
        }
      }
    }
    return removed;
  };

  function clearedTaskIds(site) {
    const live = new Set(rt.database.prepare('SELECT id FROM tasks WHERE site_id = ?').all(site).map(r => r.id));
    return rt.database.prepare('SELECT task_id FROM cleared_archive_ids WHERE site_id = ?').all(site).map(r => r.task_id).filter(id => !live.has(id) && validTaskId(id));
  }

  rt.attachmentsUsage = function attachmentsUsage() {
    const all = folderSize(rt.attachmentsDir);
    let cleared = { bytes: 0, files: 0, tasks: 0 };
    try {
      const siteDir = path.join(rt.attachmentsDir, rt.normalizeSite(rt.activeSite));
      for (const id of clearedTaskIds(rt.activeSite)) {
        const size = folderSize(path.join(siteDir, id));
        if (!size.files) continue;
        cleared.bytes += size.bytes; cleared.files += size.files; cleared.tasks++;
      }
    } catch (error) { console.warn('GRASS attachments usage failed:', error?.message || error); }
    return { ok: true, bytes: all.bytes, files: all.files, cleared };
  };

  rt.purgeClearedAttachments = async function purgeClearedAttachments() {
    const siteDir = path.join(rt.attachmentsDir, rt.normalizeSite(rt.activeSite));
    const ids = clearedTaskIds(rt.activeSite).filter(id => fs.existsSync(path.join(siteDir, id)));
    if (!ids.length) return { ok: true, removed: 0, bytes: 0 };
    const dbCopy = await rt.createDatabaseBackup('manual');
    if (!dbCopy) return { ok: false, error: 'Не удалось сделать копию базы. Файлы не удалены.' };
    if (rt.mirrorRoot()) {
      const m = await rt.mirrorBackups();
      if (!m.ok) return { ok: false, error: `Вторая папка недоступна (${m.error}). Файлы не удалены.` };
    }
    const stash = path.join(rt.backupDir, 'removed-attachments', new Date().toISOString().replace(/[:.]/g, '-'), rt.normalizeSite(rt.activeSite));
    let removed = 0; let bytes = 0;
    for (const id of ids) {
      const src = path.join(siteDir, id);
      try {
        const size = folderSize(src);
        fs.mkdirSync(stash, { recursive: true });
        try { fs.renameSync(src, path.join(stash, id)); }
        catch (_) { rt.copyMissingFiles(src, path.join(stash, id)); fs.rmSync(src, { recursive: true, force: true }); }
        removed++; bytes += size.bytes;
      } catch (error) {
        console.warn('GRASS purge attachments skipped:', id, error?.message || error);
      }
    }
    return { ok: true, removed, bytes, backup: path.basename(dbCopy) };
  };

  rt.pruneRemovedAttachments = function pruneRemovedAttachments(keepDays = REMOVED_KEEP_DAYS) {
    const root = path.join(rt.backupDir, 'removed-attachments');
    if (!fs.existsSync(root)) return 0;
    let n = 0;
    for (const name of fs.readdirSync(root)) {
      const dir = path.join(root, name);
      try {
        if (Date.now() - fs.statSync(dir).mtimeMs < keepDays * 86400000) continue;
        fs.rmSync(dir, { recursive: true, force: true }); n++;
      } catch (_) {}
    }
    return n;
  };

  rt.registerAttachmentIpc = function registerAttachmentIpc() {
    rt.ipcMain.handle('grass-attach-add', async (_event, taskId) => {
      const tabletPhoto = typeof taskId === 'string' && /^tablet-\d+$/.test(taskId);
      if (!validTaskId(taskId)) return { ok: false, error: tabletPhoto ? 'Некорректный планшет.' : 'Некорректная задача.' };
      const dialogOpts = tabletPhoto
        ? { title: 'Прикрепить фото к планшету', properties: ['openFile', 'multiSelections'], filters: [{ name: 'Фото', extensions: ['jpg', 'jpeg', 'png', 'webp', 'gif'] }] }
        : { title: 'Прикрепить файлы к задаче', properties: ['openFile', 'multiSelections'] };
      const result = await rt.dialog.showOpenDialog(rt.mainWindow, dialogOpts);
      if (result.canceled || !result.filePaths?.length) return { ok: true, items: [], skipped: [] };
      return rt.copyAttachments(taskId, result.filePaths);
    });
    rt.ipcMain.handle('grass-attach-open', async (_event, stored) => {
      const full = rt.attachmentFullPath(stored);
      if (!full) return { ok: false, error: 'Некорректный путь вложения.' };
      if (!fs.existsSync(full)) return { ok: false, error: 'Файл вложения не найден в папке данных.' };
      const bad = attachmentBlocked(full);
      if (bad) return { ok: false, blocked: true, error: `Файл .${bad} из программы не открывается — он может быть опасен. Нажмите «Показать в папке» и проверьте его антивирусом.` };
      const error = await rt.shell.openPath(full);
      return { ok: !error, error: error || null };
    });
    rt.ipcMain.handle('grass-attach-reveal', (_event, stored) => {
      const full = rt.attachmentFullPath(stored);
      if (!full || !fs.existsSync(full)) return { ok: false, error: 'Файл вложения не найден.' };
      rt.shell.showItemInFolder(full);
      return { ok: true };
    });
    rt.ipcMain.on('grass-attach-blocked-ext', (event) => { event.returnValue = [...BLOCKED_ATTACH_EXT]; });
    rt.ipcMain.handle('grass-attach-exists', (_event, list) => {
      const out = {};
      for (const stored of Array.isArray(list) ? list.slice(0, 500) : []) {
        const full = rt.attachmentFullPath(stored);
        out[stored] = !!(full && fs.existsSync(full));
      }
      return out;
    });
  };
}

module.exports = { attach, BLOCKED_ATTACH_EXT };