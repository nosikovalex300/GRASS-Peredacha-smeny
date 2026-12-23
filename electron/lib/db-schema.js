'use strict';

/** Дополнительные индексы и лёгкие миграции схемы (1.7.14). */
function ensurePerformanceIndexes(database) {
  if (!database) return;
  database.exec(`
    CREATE INDEX IF NOT EXISTS idx_tasks_site_state ON tasks(site_id, state);
    CREATE INDEX IF NOT EXISTS idx_tasks_site_status ON tasks(site_id, status);
    CREATE INDEX IF NOT EXISTS idx_task_history_task_when ON task_history(task_id, when_text);
  `);
}

module.exports = { ensurePerformanceIndexes };