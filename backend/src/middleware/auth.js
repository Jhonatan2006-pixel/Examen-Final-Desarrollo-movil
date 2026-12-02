import jwt from 'jsonwebtoken';
import { config } from '../config.js';
import { db } from '../db.js';
import { HttpError } from '../errores.js';

const buscarUsuario = db.prepare('SELECT id, correo FROM usuarios WHERE id = ?');

/**
 * Valida el encabezado "Authorization: Bearer <token>".
 * Sin token, token inválido/expirado o usuario inexistente => 401.
 */
export function autenticar(req, _res, next) {
  const encabezado = req.get('Authorization') ?? '';
  const [esquema, token] = encabezado.split(' ');
  if (esquema !== 'Bearer' || !token) {
    throw new HttpError(401, 'No autenticado: falta el token de acceso.');
  }

  let payload;
  try {
    payload = jwt.verify(token, config.jwtSecret);
  } catch {
    throw new HttpError(401, 'La sesión expiró o el token no es válido.');
  }

  const usuario = buscarUsuario.get(Number(payload.sub));
  if (!usuario) throw new HttpError(401, 'El usuario del token ya no existe.');

  req.usuario = usuario;
  next();
}
