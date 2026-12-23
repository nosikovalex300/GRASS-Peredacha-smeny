'use strict';

const security = require('./security');
const health = require('./health');
const attachments = require('./attachments');
const listBackups = require('./list-backups');

function installModules(rt) {
  security.attach(rt);
  health.attach(rt);
  attachments.attach(rt);
  listBackups.attach(rt);
}

module.exports = { installModules };