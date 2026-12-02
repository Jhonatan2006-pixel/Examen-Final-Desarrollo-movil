import express from 'express';
import cors from 'cors';
import multer from 'multer';
import { config } from './config.js';
import { seed } from './db.js';
import { HttpError } from './errores.js';
import { autenticar } from './middleware/auth.js';
import { authRouter } from './routes/auth.js';
import { perfilRouter } from './routes/perfil.js';
import { tiposRouter } from './routes/tipos.js';
import { inspeccionesRouter } from './routes/inspecciones.js';

seed();

export const app = express();

// Detrás de Caddy (proxy inverso) para respetar X-Forwarded-Proto/Host al construir URLs.
app.set('trust proxy', true);
app.use(cors());
app.use(express.json({ limit: '1mb' }));

app.get('/', (_req, res) => res.json({ api: 'InspectaApp', estado: 'ok' }));

// Fotografías persistidas en disco, accesibles por URL (nombres UUID no adivinables).
app.use('/uploads', express.static(config.uploadsDir, { maxAge: '7d', fallthrough: false }));

// Pública
app.use('/auth', authRouter);

// Protegidas por token
app.use('/perfil', autenticar, perfilRouter);
app.use('/tipos-inspeccion', autenticar, tiposRouter);
app.use('/inspecciones', autenticar, inspeccionesRouter);

app.use((_req, _res, next) => next(new HttpError(404, 'Ruta no encontrada.')));

// Manejador central de errores => { mensaje, errores? } con el código HTTP correcto.
app.use((err, _req, res, _next) => {
  if (err instanceof multer.MulterError) {
    const mensajes = {
      LIMIT_FILE_SIZE: 'Cada fotografía debe pesar como máximo 5 MB.',
      LIMIT_FILE_COUNT: 'Solo se permiten hasta 3 fotografías.',
      LIMIT_UNEXPECTED_FILE: 'Solo se permiten hasta 3 fotografías en el campo "fotos".',
    };
    return res.status(422).json({
      mensaje: 'Los datos enviados no son válidos.',
      errores: { fotos: mensajes[err.code] ?? err.message },
    });
  }
  if (err?.type === 'entity.parse.failed') {
    return res.status(400).json({ mensaje: 'El cuerpo de la petición no es JSON válido.' });
  }
  if (err?.status === 404 || err?.code === 'ENOENT') {
    return res.status(404).json({ mensaje: 'Archivo no encontrado.' });
  }
  if (err instanceof HttpError) {
    return res.status(err.status).json({ mensaje: err.message, ...(err.errores && { errores: err.errores }) });
  }
  console.error(err);
  res.status(500).json({ mensaje: 'Error interno del servidor.' });
});
