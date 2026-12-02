import path from 'node:path';
import { fileURLToPath } from 'node:url';

const raiz = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

export const config = {
  port: Number(process.env.PORT ?? 3000),
  // En producción se define JWT_SECRET en el archivo .env del servidor.
  jwtSecret: process.env.JWT_SECRET ?? 'inspecta-dev-secret-cambiar-en-produccion',
  jwtExpiresIn: process.env.JWT_EXPIRES_IN ?? '7d',
  // Últimos cuatro dígitos del carné del estudiante (202401982).
  carneUltimos4: process.env.CARNE_ULTIMOS4 ?? '1982',
  dbPath: process.env.DB_PATH ?? path.join(raiz, 'data', 'inspecta.db'),
  uploadsDir: process.env.UPLOADS_DIR ?? path.join(raiz, 'uploads'),
  // URL pública base para construir las URLs de las fotografías.
  // Si no se define, se deduce de cada petición (protocolo + host).
  publicUrl: process.env.PUBLIC_URL ?? '',
  maxFotoBytes: 5 * 1024 * 1024,
};
