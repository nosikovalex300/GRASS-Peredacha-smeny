// Быстрая проверка main после рефакторинга: стенд + IPC «Здоровье» и бэкапы.
'use strict';
const path = require('path');
const fs = require('fs');
const http = require('http');
const { spawn } = require('child_process');

const appDir = path.resolve(__dirname, '..');
const userData = fs.mkdtempSync(path.join(require('os').tmpdir(), 'grass-smoke-'));
const port = 19650 + Math.floor(Math.random() * 500);

function post(pathname, body) {
  return new Promise((resolve, reject) => {
    const req = http.request({
      hostname: '127.0.0.1', port, path: pathname, method: 'POST',
      headers: { 'Content-Type': 'application/json' }
    }, res => {
      let b = '';
      res.on('data', c => b += c);
      res.on('end', () => {
        try { resolve(JSON.parse(b)); } catch (e) { reject(e); }
      });
    });
    req.on('error', reject);
    req.write(JSON.stringify(body));
    req.end();
  });
}

function get(pathname) {
  return new Promise((resolve, reject) => {
    http.get(`http://127.0.0.1:${port}${pathname}`, res => {
      let b = '';
      res.on('data', c => b += c);
      res.on('end', () => resolve(b));
    }).on('error', reject);
  });
}

async function waitReady(proc, ms = 30000) {
  const t0 = Date.now();
  while (Date.now() - t0 < ms) {
    if (proc.exitCode != null) throw new Error(`stand exited ${proc.exitCode}`);
    try {
      const s = JSON.parse(await get('/__state'));
      if (s.windows >= 1) return s;
    } catch (_) {}
    await new Promise(r => setTimeout(r, 300));
  }
  throw new Error('stand timeout');
}

async function main() {
  const proc = spawn(process.execPath, ['--no-warnings', path.join(__dirname, 'e2e', 'run-main.js'), appDir, userData, String(port)], {
    stdio: ['ignore', 'pipe', 'pipe'],
    env: { ...process.env, GRASS_STAND_STDIN_QUIT: '1' }
  });
  let stderr = '';
  proc.stderr.on('data', c => { stderr += c; });

  const failures = [];
  try {
    const state = await waitReady(proc);
    if (state.mainErrors?.length) failures.push(`mainErrors: ${state.mainErrors.join(' | ')}`);

    const html = await get('/index.html');
    for (const s of ['app-format.js', 'app.js', 'app-archive.js', 'app-history.js', 'ui-health.js', 'ui-handover.js', 'ui-tablets.js']) {
      if (!html.includes(s)) failures.push(`index.html missing script ${s}`);
      const code = await get('/' + s);
      if (!code || code.length < 10) failures.push(`cannot load ${s}`);
    }

    const sec = JSON.parse(await get('/__security'));
    if (sec.navigateAway !== 'запрещено') failures.push(`security navigateAway=${sec.navigateAway}`);

    const backup = await post('/__invoke', { channel: 'grass-admin-create-backup', args: [] });
    if (!backup.value?.ok) failures.push(`create-backup failed: ${backup.error || JSON.stringify(backup.value)}`);

    const health = await post('/__sync', { channel: 'grass-admin-check-health-now', args: [] });
    if (!health.value?.ok) failures.push(`check-health-now failed: ${health.error || JSON.stringify(health.value)}`);

    if (stderr.includes('backup log failed')) failures.push('stderr contains backup log failed');

    const pkg = JSON.parse(fs.readFileSync(path.join(appDir, 'package.json'), 'utf8'));
    const files = new Set(pkg.build?.files || []);
    if (!files.has('electron/**/*')) failures.push('package.json build.files missing electron/**/*');
    if (!files.has('app-format.js')) failures.push('package.json build.files missing app-format.js');

    // Старая схема backup_log без file_path — миграция при следующем запуске
    const dbPath = path.join(userData, 'data', 'grass.db');
    if (fs.existsSync(dbPath)) {
      const { DatabaseSync } = require('node:sqlite');
      const db = new DatabaseSync(dbPath);
      db.exec('DROP TABLE IF EXISTS backup_log');
      db.exec(`CREATE TABLE backup_log (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        file_name TEXT NOT NULL,
        created_at TEXT NOT NULL,
        kind TEXT NOT NULL
      )`);
      db.close();
    }

    proc.kill();
    await new Promise(r => setTimeout(r, 500));
    const proc2 = spawn(process.execPath, ['--no-warnings', path.join(__dirname, 'e2e', 'run-main.js'), appDir, userData, String(port + 1)], {
      stdio: ['ignore', 'pipe', 'pipe'],
      env: process.env
    });
    let stderr2 = '';
    proc2.stderr.on('data', c => { stderr2 += c; });
    const port2 = port + 1;
    const get2 = p => new Promise((resolve, reject) => {
      http.get(`http://127.0.0.1:${port2}${p}`, res => {
        let b = ''; res.on('data', c => b += c); res.on('end', () => resolve(b));
      }).on('error', reject);
    });
    const post2 = (pathname, body) => new Promise((resolve, reject) => {
      const req = http.request({
        hostname: '127.0.0.1', port: port2, path: pathname, method: 'POST',
        headers: { 'Content-Type': 'application/json' }
      }, res => {
        let b = ''; res.on('data', c => b += c); res.on('end', () => tryParse(resolve, reject, b));
      });
      req.on('error', reject);
      req.write(JSON.stringify(body));
      req.end();
    });
    function tryParse(resolve, reject, b) {
      try { resolve(JSON.parse(b)); } catch (e) { reject(e); }
    }
    const t0 = Date.now();
    while (Date.now() - t0 < 30000) {
      if (proc2.exitCode != null) break;
      try {
        const s = JSON.parse(await get2('/__state'));
        if (s.windows >= 1) {
          const b2 = await post2('/__invoke', { channel: 'grass-admin-create-backup', args: [] });
          if (!b2.value?.ok) failures.push(`legacy backup_log migration: create-backup failed`);
          if (stderr2.includes('backup log failed')) failures.push('legacy schema: backup log failed in stderr');
          const { DatabaseSync } = require('node:sqlite');
          const db = new DatabaseSync(dbPath);
          const cols = db.prepare('PRAGMA table_info(backup_log)').all().map(r => r.name);
          db.close();
          if (!cols.includes('file_path')) failures.push(`legacy schema: file_path still missing: ${cols.join(',')}`);
          break;
        }
      } catch (_) {}
      await new Promise(r => setTimeout(r, 300));
    }
    proc2.kill();

    if (failures.length) {
      console.error('SMOKE FAILED:\n' + failures.map(f => ' - ' + f).join('\n'));
      if (stderr) console.error('stderr1:\n' + stderr.slice(-2000));
      if (stderr2) console.error('stderr2:\n' + stderr2.slice(-2000));
      process.exit(1);
    }
    console.log('SMOKE OK: stand, backup, health, security, legacy backup_log migration, build.files');
  } finally {
    try { proc.kill(); } catch (_) {}
    try { fs.rmSync(userData, { recursive: true, force: true }); } catch (_) {}
  }
}

main().catch(e => { console.error(e); process.exit(1); });