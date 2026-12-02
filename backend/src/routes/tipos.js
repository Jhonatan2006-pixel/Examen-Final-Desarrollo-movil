import { Router } from 'express';
import { db } from '../db.js';

export const tiposRouter = Router();

const listarTipos = db.prepare(
  'SELECT id, nombre, descripcion, icono FROM tipos_inspeccion ORDER BY nombre',
);

tiposRouter.get('/', (_req, res) => {
  res.json(listarTipos.all());
});
