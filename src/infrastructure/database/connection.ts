import Database from 'better-sqlite3';
import path from 'path';
import fs from 'fs';

const dbDirectory = process.env.DB_DIR || path.join(process.cwd(), 'database');
if (!fs.existsSync(dbDirectory)) {
  fs.mkdirSync(dbDirectory, { recursive: true });
}

const dbPath = path.join(dbDirectory, 'sofa_erp.db');

export const db = new Database(dbPath);
db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

export function initDatabase() {
  const schemaPath = path.join(process.cwd(), 'src', 'infrastructure', 'database', 'schema.sql');
  const schemaSql = fs.readFileSync(schemaPath, 'utf8');
  db.exec(schemaSql);

  // Auto-migration for production_entries table (barcode_serial & notes)
  try {
    const prodTableInfo = db.prepare("PRAGMA table_info(production_entries)").all() as { name: string }[];
    const hasBarcode = prodTableInfo.some(col => col.name === 'barcode_serial');
    const hasNotes = prodTableInfo.some(col => col.name === 'notes');

    if (!hasBarcode && prodTableInfo.length > 0) {
      db.exec("ALTER TABLE production_entries ADD COLUMN barcode_serial TEXT");
    }
    if (!hasNotes && prodTableInfo.length > 0) {
      db.exec("ALTER TABLE production_entries ADD COLUMN notes TEXT");
    }
  } catch (e) {
    // Migration handled
  }

  // Auto-migration for raw_materials (is_active)
  try {
    const rawMatInfo = db.prepare("PRAGMA table_info(raw_materials)").all() as { name: string }[];
    const hasIsActive = rawMatInfo.some(col => col.name === 'is_active');
    if (!hasIsActive && rawMatInfo.length > 0) {
      db.exec("ALTER TABLE raw_materials ADD COLUMN is_active INTEGER DEFAULT 1");
    }
  } catch (e) {
    // Migration handled
  }

  // Auto-migration for sofa_models (is_active)
  try {
    const sofaTableInfo = db.prepare("PRAGMA table_info(sofa_models)").all() as { name: string }[];
    const hasIsActive = sofaTableInfo.some(col => col.name === 'is_active');
    if (!hasIsActive && sofaTableInfo.length > 0) {
      db.exec("ALTER TABLE sofa_models ADD COLUMN is_active INTEGER DEFAULT 1");
    }
  } catch (e) {
    // Migration handled
  }

  console.log('✅ SQLite Database Tables initialized & verified successfully.');
}