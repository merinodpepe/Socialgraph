import type { DatabaseSync } from 'node:sqlite'

/**
 * Migraciones en orden. Cada una es SQL congelado: nunca se edita una ya publicada, se añade otra.
 * La versión aplicada se guarda en PRAGMA user_version.
 */
export const MIGRATIONS: readonly string[] = [
  /* v1 — esquema inicial */ `
  CREATE TABLE persons (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    nickname TEXT,
    gender TEXT NOT NULL CHECK (gender IN ('m', 'f', 'x')),
    is_me INTEGER NOT NULL DEFAULT 0,
    photo_path TEXT,
    birthday TEXT,
    notes TEXT NOT NULL DEFAULT '',
    phone TEXT,
    email TEXT,
    socials TEXT NOT NULL DEFAULT '{}',
    tags TEXT NOT NULL DEFAULT '[]',
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );
  CREATE UNIQUE INDEX persons_one_me ON persons (is_me) WHERE is_me = 1;

  CREATE TABLE circles (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    color TEXT NOT NULL,
    parent_id TEXT REFERENCES circles (id),
    sort INTEGER NOT NULL DEFAULT 0
  );
  CREATE UNIQUE INDEX circles_name ON circles (name COLLATE NOCASE);

  CREATE TABLE memberships (
    id TEXT PRIMARY KEY,
    person_id TEXT NOT NULL REFERENCES persons (id),
    circle_id TEXT NOT NULL REFERENCES circles (id),
    is_primary INTEGER NOT NULL DEFAULT 0,
    UNIQUE (person_id, circle_id)
  );
  CREATE UNIQUE INDEX memberships_one_primary ON memberships (person_id) WHERE is_primary = 1;

  CREATE TABLE family_links (
    id TEXT PRIMARY KEY,
    kind TEXT NOT NULL CHECK (kind IN ('parent', 'partner')),
    a TEXT NOT NULL REFERENCES persons (id),
    b TEXT NOT NULL REFERENCES persons (id),
    status TEXT CHECK (status IN ('pareja', 'casados', 'ex')),
    CHECK (a <> b)
  );

  CREATE TABLE ties (
    id TEXT PRIMARY KEY,
    a TEXT NOT NULL REFERENCES persons (id),
    b TEXT NOT NULL REFERENCES persons (id),
    type TEXT NOT NULL CHECK (type IN ('amistad', 'pareja', 'ex_pareja', 'lio', 'sexo', 'companero', 'conocido', 'familiar')),
    closeness REAL CHECK (closeness BETWEEN -5 AND 5),
    label TEXT NOT NULL DEFAULT '',
    context_circle_id TEXT REFERENCES circles (id),
    since_year INTEGER,
    notes TEXT NOT NULL DEFAULT '',
    CHECK (a <> b)
  );

  CREATE TABLE layout (
    id TEXT PRIMARY KEY,
    view TEXT NOT NULL,
    person_id TEXT NOT NULL REFERENCES persons (id),
    x REAL NOT NULL,
    y REAL NOT NULL,
    pinned INTEGER NOT NULL DEFAULT 0,
    UNIQUE (view, person_id)
  );

  CREATE TABLE view_state (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL
  );

  CREATE TABLE history (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    label TEXT NOT NULL,
    ops TEXT NOT NULL,
    inverse TEXT NOT NULL,
    undone INTEGER NOT NULL DEFAULT 0,
    at TEXT NOT NULL
  );
  `,
  /* v2 — hermanos como hecho genealógico (SQLite no permite cambiar un CHECK: se recrea la tabla) */ `
  CREATE TABLE family_links_v2 (
    id TEXT PRIMARY KEY,
    kind TEXT NOT NULL CHECK (kind IN ('parent', 'partner', 'sibling')),
    a TEXT NOT NULL REFERENCES persons (id),
    b TEXT NOT NULL REFERENCES persons (id),
    status TEXT CHECK (status IN ('pareja', 'casados', 'ex')),
    CHECK (a <> b)
  );
  INSERT INTO family_links_v2 SELECT id, kind, a, b, status FROM family_links;
  DROP TABLE family_links;
  ALTER TABLE family_links_v2 RENAME TO family_links;
  `,
]

export function migrate(db: DatabaseSync): void {
  const row = db.prepare('PRAGMA user_version').get()
  const current = Number(row?.user_version ?? 0)
  if (current > MIGRATIONS.length) {
    throw new Error(`La base de datos es de una versión más nueva de la app (v${current}).`)
  }
  for (let v = current; v < MIGRATIONS.length; v++) {
    db.exec('BEGIN IMMEDIATE')
    try {
      db.exec(MIGRATIONS[v] ?? '')
      db.exec(`PRAGMA user_version = ${v + 1}`)
      db.exec('COMMIT')
    } catch (error) {
      db.exec('ROLLBACK')
      throw error
    }
  }
}
