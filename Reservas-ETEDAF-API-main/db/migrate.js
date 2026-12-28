require('dotenv').config();
const fs = require('node:fs');
const path = require('node:path');
const db = require('../config/dbTurso');

async function ensureColumn(tableName, columnName, definition) {
  const info = await db.execute(`PRAGMA table_info(${tableName})`);
  const exists = info.rows.some((col) => col.name === columnName);
  if (!exists) {
    await db.execute(`ALTER TABLE ${tableName} ADD COLUMN ${columnName} ${definition}`);
    console.log(`Added column ${tableName}.${columnName}`);
  }
}

async function migrate() {
  const schemaPath = path.join(__dirname, 'schema.sql');
  const rawSql = fs.readFileSync(schemaPath, 'utf8');
  const cleanedSql = rawSql
    .split('\n')
    .filter((line) => !line.trim().startsWith('--'))
    .join('\n');
  const statements = cleanedSql
    .split(';')
    .map((s) => s.trim())
    .filter((s) => s.length > 0);

  for (const statement of statements) {
    await db.execute(statement);
  }

  await ensureColumn('users', 'is_owner', 'INTEGER NOT NULL DEFAULT 0');
  await ensureColumn('users', 'active', 'INTEGER NOT NULL DEFAULT 1');
  await ensureColumn('classes', 'active', 'INTEGER NOT NULL DEFAULT 1');
  await ensureColumn('classes', 'description', 'TEXT');
  await ensureColumn('class_reservations', 'updated_at', 'TEXT');
  await ensureColumn('class_reservations', 'updated_by', 'INTEGER');
  await ensureColumn('equipments', 'active', 'INTEGER NOT NULL DEFAULT 1');
  await ensureColumn('equipments', 'description', 'TEXT');

  console.log('Database migration completed successfully.');
}

migrate().catch((err) => {
  console.error('Migration failed:', err);
  process.exit(1);
});
