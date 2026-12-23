'use strict';

const fs = require('fs');
const path = require('path');

const MIRROR_PREFIX = 'mirror:';

function backupFilesIn(dir, prefix = '') {
  if (!dir || !fs.existsSync(dir)) return [];
  return fs.readdirSync(dir)
    .filter(name => /^grass-.*\.db$/i.test(name))
    .map(name => {
      const full = path.join(dir, name);
      try {
        const stat = fs.statSync(full);
        return { name: prefix + name, path: full, size: stat.size, createdAt: stat.mtime.toISOString(), mirror: !!prefix };
      } catch (error) {
        console.warn('GRASS backup file skipped:', name, error?.message || error);
        return null;
      }
    })
    .filter(Boolean);
}

function listDatabaseBackups(rt) {
  let mirror = [];
  try {
    const root = rt.mirrorRoot();
    if (root) mirror = backupFilesIn(path.join(root, 'db'), MIRROR_PREFIX);
  } catch (_) {}
  return [...backupFilesIn(rt.backupDir), ...mirror].sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
}

function attach(rt) {
  rt.listDatabaseBackups = () => listDatabaseBackups(rt);
  rt.MIRROR_PREFIX = MIRROR_PREFIX;
  rt.backupFilesIn = backupFilesIn;
}

module.exports = { attach, listDatabaseBackups, backupFilesIn, MIRROR_PREFIX };