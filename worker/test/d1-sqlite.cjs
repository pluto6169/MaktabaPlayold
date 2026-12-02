/* ============================================================
   D1 adapter over Node 24's built-in node:sqlite (test only).
   يوفّر نفس واجهة D1 المستخدمة في Worker:
     prepare(sql).bind(...).first() / .all() / .run(), batch().
   ============================================================ */

'use strict';

const { DatabaseSync } = require('node:sqlite');

class Statement {
  constructor(db, sql) {
    this.db = db;
    this.sql = sql;
    this.params = [];
  }

  bind(...params) {
    this.params = params.map(normalize);
    return this;
  }

  async first(column) {
    const row = this.db.prepare(this.sql).get(...this.params);
    if (!row) return null;
    if (column) return row[column] === undefined ? null : row[column];
    return row;
  }

  async all() {
    const rows = this.db.prepare(this.sql).all(...this.params);
    return { results: rows, success: true, meta: { changes: 0 } };
  }

  async run() {
    const info = this.db.prepare(this.sql).run(...this.params);
    return {
      success: true,
      meta: {
        changes: Number(info.changes || 0),
        last_row_id: Number(info.lastInsertRowid || 0)
      }
    };
  }
}

function normalize(value) {
  if (value === undefined) return null;
  if (typeof value === 'boolean') return value ? 1 : 0;
  return value;
}

class D1Database {
  constructor(location) {
    this.db = new DatabaseSync(location || ':memory:');
    this.db.exec('PRAGMA foreign_keys = ON;');
  }

  prepare(sql) {
    return new Statement(this.db, sql);
  }

  async batch(statements) {
    const out = [];
    for (const stmt of statements) out.push(await stmt.run());
    return out;
  }

  async exec(sql) {
    this.db.exec(sql);
    return { count: 1, duration: 0 };
  }

  close() {
    this.db.close();
  }
}

module.exports = { D1Database };
