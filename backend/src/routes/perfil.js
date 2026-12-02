import { Router } from 'express';
import { config } from '../config.js';
import { db } from '../db.js';
import { HttpError, errorValidacion } from '../errores.js';

export const perfilRouter = Router();

const obtenerUsuario = db.prepare('SELECT * FROM usuarios WHERE id = ?');
const actualizarUsuario = db.prepare(`
  UPDATE usuarios SET nombre_completo = ?, telefono = ?, cargo = ?, zona_asignada = ? WHERE id = ?
`);

const TELEFONO_RE = /^[0-9+\-\s]{8,15}$/;

export function perfilPublico(u) {
  return {
    id: u.id,
    correo: u.correo,
    nombre_completo: u.nombre_completo,
    telefono: u.telefono,
    cargo: u.cargo,
    zona_asignada: u.zona_asignada,
  };
}

perfilRouter.get('/', (req, res) => {
  const usuario = obtenerUsuario.get(req.usuario.id);
  if (!usuario) throw new HttpError(404, 'Perfil no encontrado.');
  res.json({ ...perfilPublico(usuario), carne: config.carneUltimos4 });
});

perfilRouter.put('/', (req, res) => {
  const texto = (campo) => String(req.body?.[campo] ?? '').trim();
  const datos = {
    nombre_completo: texto('nombre_completo'),
    telefono: texto('telefono'),
    cargo: texto('cargo'),
    zona_asignada: texto('zona_asignada'),
  };

  const errores = {};
  if (datos.nombre_completo.length < 3 || datos.nombre_completo.length > 80) {
    errores.nombre_completo = 'El nombre completo debe tener entre 3 y 80 caracteres.';
  }
  if (!TELEFONO_RE.test(datos.telefono)) {
    errores.telefono = 'El teléfono debe tener entre 8 y 15 dígitos (se permiten +, - y espacios).';
  }
  if (datos.cargo.length < 2 || datos.cargo.length > 50) {
    errores.cargo = 'El cargo debe tener entre 2 y 50 caracteres.';
  }
  if (datos.zona_asignada.length < 2 || datos.zona_asignada.length > 60) {
    errores.zona_asignada = 'La zona asignada debe tener entre 2 y 60 caracteres.';
  }
  if (Object.keys(errores).length) throw errorValidacion(errores);

  actualizarUsuario.run(
    datos.nombre_completo,
    datos.telefono,
    datos.cargo,
    datos.zona_asignada,
    req.usuario.id,
  );
  res.json({ ...perfilPublico(obtenerUsuario.get(req.usuario.id)), carne: config.carneUltimos4 });
});
