import { Router } from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { config } from '../config.js';
import { db } from '../db.js';
import { HttpError, errorValidacion } from '../errores.js';
import { perfilPublico } from './perfil.js';

export const authRouter = Router();

const CORREO_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const buscarPorCorreo = db.prepare('SELECT * FROM usuarios WHERE correo = ?');

authRouter.post('/login', (req, res) => {
  const correo = String(req.body?.correo ?? '').trim().toLowerCase();
  const password = String(req.body?.password ?? '');

  const errores = {};
  if (!CORREO_RE.test(correo)) errores.correo = 'Ingrese un correo válido.';
  if (password.length < 6) errores.password = 'La contraseña debe tener al menos 6 caracteres.';
  if (Object.keys(errores).length) throw errorValidacion(errores);

  const usuario = buscarPorCorreo.get(correo);
  if (!usuario || !bcrypt.compareSync(password, usuario.password_hash)) {
    throw new HttpError(401, 'Correo o contraseña incorrectos.');
  }

  const token = jwt.sign({ sub: String(usuario.id), correo: usuario.correo }, config.jwtSecret, {
    expiresIn: config.jwtExpiresIn,
  });

  res.json({ token, usuario: perfilPublico(usuario), carne: config.carneUltimos4 });
});
