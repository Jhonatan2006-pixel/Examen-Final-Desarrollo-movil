import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import bcrypt from 'bcryptjs';
import { config } from './config.js';

fs.mkdirSync(path.dirname(config.dbPath), { recursive: true });

export const db = new DatabaseSync(config.dbPath);
db.exec('PRAGMA foreign_keys = ON; PRAGMA journal_mode = WAL;');

db.exec(`
  CREATE TABLE IF NOT EXISTS usuarios (
    id                 INTEGER PRIMARY KEY AUTOINCREMENT,
    correo             TEXT    NOT NULL UNIQUE,
    password_hash      TEXT    NOT NULL,
    nombre_completo    TEXT    NOT NULL,
    telefono           TEXT    NOT NULL DEFAULT '',
    cargo              TEXT    NOT NULL DEFAULT '',
    zona_asignada      TEXT    NOT NULL DEFAULT '',
    ultimo_correlativo INTEGER NOT NULL DEFAULT 0,
    creado_en          TEXT    NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS tipos_inspeccion (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    nombre      TEXT NOT NULL UNIQUE,
    descripcion TEXT NOT NULL DEFAULT '',
    icono       TEXT NOT NULL DEFAULT 'clipboard-outline'
  );

  CREATE TABLE IF NOT EXISTS inspecciones (
    id                   INTEGER PRIMARY KEY AUTOINCREMENT,
    usuario_id           INTEGER NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
    tipo_id              INTEGER NOT NULL REFERENCES tipos_inspeccion(id),
    correlativo          INTEGER NOT NULL,
    codigo               TEXT    NOT NULL,
    sitio                TEXT    NOT NULL,
    fecha                TEXT    NOT NULL,
    estado               TEXT    NOT NULL CHECK (estado IN ('CONFORME', 'NO_CONFORME')),
    severidad            TEXT    CHECK (severidad IN ('BAJA', 'MEDIA', 'ALTA', 'CRITICA')),
    observaciones        TEXT    NOT NULL DEFAULT '',
    requiere_seguimiento INTEGER NOT NULL DEFAULT 0,
    fecha_seguimiento    TEXT,
    creado_en            TEXT    NOT NULL DEFAULT (datetime('now')),
    UNIQUE (usuario_id, correlativo)
  );

  CREATE TABLE IF NOT EXISTS fotografias (
    id            INTEGER PRIMARY KEY AUTOINCREMENT,
    inspeccion_id INTEGER NOT NULL REFERENCES inspecciones(id) ON DELETE CASCADE,
    archivo       TEXT    NOT NULL,
    mime          TEXT    NOT NULL,
    tamano        INTEGER NOT NULL,
    orden         INTEGER NOT NULL
  );

  CREATE INDEX IF NOT EXISTS idx_inspecciones_usuario ON inspecciones(usuario_id);
  CREATE INDEX IF NOT EXISTS idx_fotografias_inspeccion ON fotografias(inspeccion_id);
`);

const TIPOS = [
  ['Extintores', 'Carga, presión, vencimiento y señalización de extintores.', 'flame-outline'],
  ['Instalaciones eléctricas', 'Tableros, cableado, tomacorrientes y puesta a tierra.', 'flash-outline'],
  ['Bodegas', 'Orden, estanterías, almacenamiento y rutas de evacuación.', 'cube-outline'],
  ['Maquinaria industrial', 'Guardas de seguridad, mantenimiento y paro de emergencia.', 'cog-outline'],
  ['Salidas de emergencia', 'Puertas, iluminación de emergencia y rutas libres.', 'exit-outline'],
  ['Señalización de seguridad', 'Rótulos, rutas de evacuación y puntos de reunión.', 'warning-outline'],
];

const USUARIOS = [
  {
    correo: 'inspector@gmail.com',
    password: 'inspector123',
    nombre_completo: 'inspector123',
    telefono: '5555-1982',
    cargo: 'Inspector de campo',
    zona_asignada: 'Zona 10, Ciudad de Guatemala',
  },
  // Segundo usuario para comprobar el aislamiento de datos entre usuarios.
  {
    correo: 'supervisor@gmail.com',
    password: 'supervisor123',
    nombre_completo: 'Supervisor de Pruebas',
    telefono: '5555-0000',
    cargo: 'Supervisor',
    zona_asignada: 'Mixco',
  },
];

export function seed() {
  const insertarTipo = db.prepare(
    'INSERT OR IGNORE INTO tipos_inspeccion (nombre, descripcion, icono) VALUES (?, ?, ?)',
  );
  for (const tipo of TIPOS) insertarTipo.run(...tipo);

  const existe = db.prepare('SELECT id FROM usuarios WHERE correo = ?');
  const insertarUsuario = db.prepare(`
    INSERT INTO usuarios (correo, password_hash, nombre_completo, telefono, cargo, zona_asignada)
    VALUES (?, ?, ?, ?, ?, ?)
  `);
  for (const u of USUARIOS) {
    if (existe.get(u.correo)) continue;
    insertarUsuario.run(
      u.correo,
      bcrypt.hashSync(u.password, 10),
      u.nombre_completo,
      u.telefono,
      u.cargo,
      u.zona_asignada,
    );
  }
}

/** Ejecuta fn dentro de una transacción; revierte si lanza un error. */
export function transaccion(fn) {
  db.exec('BEGIN IMMEDIATE');
  try {
    const resultado = fn();
    db.exec('COMMIT');
    return resultado;
  } catch (error) {
    db.exec('ROLLBACK');
    throw error;
  }
}
