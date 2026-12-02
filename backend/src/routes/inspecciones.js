import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { Router } from 'express';
import multer from 'multer';
import { config } from '../config.js';
import { db, transaccion } from '../db.js';
import { HttpError, errorValidacion } from '../errores.js';

export const inspeccionesRouter = Router();

export const ESTADOS = ['CONFORME', 'NO_CONFORME'];
export const SEVERIDADES = ['BAJA', 'MEDIA', 'ALTA', 'CRITICA'];
const MIME_PERMITIDOS = { 'image/jpeg': '.jpg', 'image/png': '.png', 'image/webp': '.webp' };
const MAX_FOTOS = 3;

fs.mkdirSync(config.uploadsDir, { recursive: true });

// ---------- Subida de fotografías (multipart/form-data) ----------

const upload = multer({
  storage: multer.diskStorage({
    destination: config.uploadsDir,
    // Nombre aleatorio e impredecible: la URL de la foto no revela datos ni es adivinable.
    filename: (_req, file, cb) => cb(null, crypto.randomUUID() + MIME_PERMITIDOS[file.mimetype]),
  }),
  limits: { fileSize: config.maxFotoBytes, files: MAX_FOTOS, fields: 20 },
  fileFilter: (_req, file, cb) => {
    if (MIME_PERMITIDOS[file.mimetype]) return cb(null, true);
    cb(errorValidacion({ fotos: 'Solo se permiten imágenes JPG, PNG o WEBP.' }));
  },
});

function borrarArchivos(archivos = []) {
  for (const f of archivos) fs.rmSync(f.path ?? path.join(config.uploadsDir, f), { force: true });
}

// ---------- Consultas ----------

const sqlBase = `
  SELECT i.*, t.nombre AS tipo_nombre, t.icono AS tipo_icono,
         (SELECT archivo FROM fotografias f WHERE f.inspeccion_id = i.id ORDER BY orden LIMIT 1) AS portada,
         (SELECT COUNT(*) FROM fotografias f WHERE f.inspeccion_id = i.id) AS total_fotos
  FROM inspecciones i
  JOIN tipos_inspeccion t ON t.id = i.tipo_id
`;
const listarTodas = db.prepare(`${sqlBase} WHERE i.usuario_id = ? ORDER BY i.fecha DESC, i.id DESC`);
const listarPorEstado = db.prepare(
  `${sqlBase} WHERE i.usuario_id = ? AND i.estado = ? ORDER BY i.fecha DESC, i.id DESC`,
);
const obtenerPorId = db.prepare(`${sqlBase} WHERE i.id = ?`);
const fotosDe = db.prepare('SELECT id, archivo, orden FROM fotografias WHERE inspeccion_id = ? ORDER BY orden');
const existeTipo = db.prepare('SELECT id FROM tipos_inspeccion WHERE id = ?');
const siguienteCorrelativo = db.prepare(
  'UPDATE usuarios SET ultimo_correlativo = ultimo_correlativo + 1 WHERE id = ? RETURNING ultimo_correlativo',
);
const insertarInspeccion = db.prepare(`
  INSERT INTO inspecciones
    (usuario_id, tipo_id, correlativo, codigo, sitio, fecha, estado, severidad,
     observaciones, requiere_seguimiento, fecha_seguimiento)
  VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
`);
const insertarFoto = db.prepare(
  'INSERT INTO fotografias (inspeccion_id, archivo, mime, tamano, orden) VALUES (?, ?, ?, ?, ?)',
);
const eliminarInspeccion = db.prepare('DELETE FROM inspecciones WHERE id = ?');

// ---------- Utilidades ----------

function urlBase(req) {
  return config.publicUrl || `${req.protocol}://${req.get('host')}`;
}

function urlFoto(req, archivo) {
  return archivo ? `${urlBase(req)}/uploads/${archivo}` : null;
}

function aJson(req, fila) {
  return {
    id: fila.id,
    codigo: fila.codigo,
    sitio: fila.sitio,
    tipo: { id: fila.tipo_id, nombre: fila.tipo_nombre, icono: fila.tipo_icono },
    fecha: fila.fecha,
    estado: fila.estado,
    severidad: fila.severidad,
    observaciones: fila.observaciones,
    requiere_seguimiento: Boolean(fila.requiere_seguimiento),
    fecha_seguimiento: fila.fecha_seguimiento,
    portada_url: urlFoto(req, fila.portada),
    total_fotos: fila.total_fotos,
    creado_en: fila.creado_en,
  };
}

/** Busca la inspección y verifica que pertenezca al usuario autenticado (404 / 403). */
function obtenerPropia(req) {
  const id = Number(req.params.id);
  const fila = Number.isInteger(id) && id > 0 ? obtenerPorId.get(id) : undefined;
  if (!fila) throw new HttpError(404, 'La inspección solicitada no existe.');
  if (fila.usuario_id !== req.usuario.id) {
    throw new HttpError(403, 'No tiene permiso para acceder a esta inspección.');
  }
  return fila;
}

const FECHA_RE = /^\d{4}-\d{2}-\d{2}$/;

function esFechaValida(valor) {
  if (!FECHA_RE.test(valor)) return false;
  const d = new Date(`${valor}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().startsWith(valor);
}

/**
 * "Hoy" en la zona horaria más adelantada (UTC+14), para no rechazar una fecha
 * válida del dispositivo por diferencias de zona horaria con el servidor.
 */
function hoyMasAdelantado() {
  return new Date(Date.now() + 14 * 3600 * 1000).toISOString().slice(0, 10);
}

function validarInspeccion(body, fotos) {
  const texto = (campo) => String(body?.[campo] ?? '').trim();
  const datos = {
    sitio: texto('sitio'),
    tipo_id: Number(texto('tipo_id')),
    fecha: texto('fecha'),
    estado: texto('estado').toUpperCase(),
    severidad: texto('severidad').toUpperCase() || null,
    observaciones: texto('observaciones'),
    requiere_seguimiento: ['true', '1', 'on'].includes(texto('requiere_seguimiento').toLowerCase()),
    fecha_seguimiento: texto('fecha_seguimiento') || null,
  };

  const errores = {};

  if (datos.sitio.length < 5 || datos.sitio.length > 60) {
    errores.sitio = 'El nombre del sitio debe tener entre 5 y 60 caracteres.';
  }
  if (!Number.isInteger(datos.tipo_id) || !existeTipo.get(datos.tipo_id)) {
    errores.tipo_id = 'Seleccione un tipo de inspección válido.';
  }
  if (!esFechaValida(datos.fecha)) {
    errores.fecha = 'La fecha de inspección es obligatoria (formato AAAA-MM-DD).';
  } else if (datos.fecha > hoyMasAdelantado()) {
    errores.fecha = 'La fecha de inspección no puede ser futura.';
  }
  if (!ESTADOS.includes(datos.estado)) {
    errores.estado = 'El estado debe ser CONFORME o NO_CONFORME.';
  }

  if (datos.estado === 'NO_CONFORME') {
    if (!SEVERIDADES.includes(datos.severidad)) {
      errores.severidad = 'La severidad es obligatoria si el estado es No conforme.';
    }
    if (datos.observaciones.length < 20) {
      errores.observaciones = 'Las observaciones son obligatorias (mínimo 20 caracteres) si es No conforme.';
    }
  } else {
    datos.severidad = null; // La severidad solo aplica a inspecciones No conformes.
  }
  if (datos.observaciones.length > 500) {
    errores.observaciones = 'Las observaciones no pueden superar 500 caracteres.';
  }

  if (datos.requiere_seguimiento) {
    if (!datos.fecha_seguimiento || !esFechaValida(datos.fecha_seguimiento)) {
      errores.fecha_seguimiento = 'Indique la fecha de seguimiento.';
    } else if (esFechaValida(datos.fecha) && datos.fecha_seguimiento <= datos.fecha) {
      errores.fecha_seguimiento = 'La fecha de seguimiento debe ser posterior a la fecha de inspección.';
    }
  } else {
    datos.fecha_seguimiento = null;
  }

  const minimoFotos = datos.severidad === 'CRITICA' ? 2 : 1;
  if (fotos.length < minimoFotos || fotos.length > MAX_FOTOS) {
    errores.fotos =
      minimoFotos === 2
        ? 'Una inspección con severidad Crítica requiere entre 2 y 3 fotografías.'
        : 'Debe adjuntar entre 1 y 3 fotografías.';
  }

  return { datos, errores };
}

// ---------- Endpoints ----------

// GET /inspecciones?estado=CONFORME|NO_CONFORME
inspeccionesRouter.get('/', (req, res) => {
  const estado = req.query.estado ? String(req.query.estado).toUpperCase() : null;
  if (estado && !ESTADOS.includes(estado)) {
    throw errorValidacion({ estado: 'El filtro estado debe ser CONFORME o NO_CONFORME.' });
  }
  const filas = estado ? listarPorEstado.all(req.usuario.id, estado) : listarTodas.all(req.usuario.id);
  res.json(filas.map((f) => aJson(req, f)));
});

// GET /inspecciones/:id
inspeccionesRouter.get('/:id', (req, res) => {
  const fila = obtenerPropia(req);
  const fotos = fotosDe.all(fila.id).map((f) => ({ id: f.id, orden: f.orden, url: urlFoto(req, f.archivo) }));
  res.json({ ...aJson(req, fila), fotos });
});

// POST /inspecciones (multipart/form-data con los campos y hasta 3 archivos en "fotos")
inspeccionesRouter.post('/', upload.array('fotos', MAX_FOTOS), (req, res) => {
  const fotos = req.files ?? [];
  const { datos, errores } = validarInspeccion(req.body, fotos);
  if (Object.keys(errores).length) {
    borrarArchivos(fotos);
    throw errorValidacion(errores);
  }

  let id;
  try {
    id = transaccion(() => {
      const { ultimo_correlativo: correlativo } = siguienteCorrelativo.get(req.usuario.id);
      const codigo = `INS-${config.carneUltimos4}-${String(correlativo).padStart(3, '0')}`;
      const { lastInsertRowid } = insertarInspeccion.run(
        req.usuario.id,
        datos.tipo_id,
        correlativo,
        codigo,
        datos.sitio,
        datos.fecha,
        datos.estado,
        datos.severidad,
        datos.observaciones,
        datos.requiere_seguimiento ? 1 : 0,
        datos.fecha_seguimiento,
      );
      fotos.forEach((f, i) => insertarFoto.run(lastInsertRowid, f.filename, f.mimetype, f.size, i + 1));
      return Number(lastInsertRowid);
    });
  } catch (error) {
    borrarArchivos(fotos);
    throw error;
  }

  const fila = obtenerPorId.get(id);
  const fotosJson = fotosDe.all(id).map((f) => ({ id: f.id, orden: f.orden, url: urlFoto(req, f.archivo) }));
  res.status(201).json({ ...aJson(req, fila), fotos: fotosJson });
});

// DELETE /inspecciones/:id
inspeccionesRouter.delete('/:id', (req, res) => {
  const fila = obtenerPropia(req);
  const archivos = fotosDe.all(fila.id).map((f) => f.archivo);
  eliminarInspeccion.run(fila.id); // ON DELETE CASCADE elimina los registros de fotografías.
  borrarArchivos(archivos);
  res.json({ mensaje: `Inspección ${fila.codigo} eliminada.`, id: fila.id, codigo: fila.codigo });
});
