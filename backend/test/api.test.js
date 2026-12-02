import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

// BD y carpeta de fotos temporales para no tocar los datos reales.
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'inspecta-test-'));
process.env.DB_PATH = path.join(tmp, 'test.db');
process.env.UPLOADS_DIR = path.join(tmp, 'uploads');

const { app } = await import('../src/app.js');
const { db } = await import('../src/db.js');

let server;
let base;
let tokenInspector;
let tokenSupervisor;
let tipoId;

// JPEG mínimo (1x1) para simular fotografías.
const JPEG = Buffer.from(
  '/9j/4AAQSkZJRgABAQEASABIAAD/2wBDAP//////////////////////////////////////////////////////////////////////////////////////wgALCAABAAEBAREA/8QAFBABAAAAAAAAAAAAAAAAAAAAAP/aAAgBAQABPxA=',
  'base64',
);

const hoy = () => new Date().toISOString().slice(0, 10);
const sumarDias = (fecha, dias) =>
  new Date(Date.parse(`${fecha}T00:00:00Z`) + dias * 86400000).toISOString().slice(0, 10);

async function login(correo, password) {
  const r = await fetch(`${base}/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ correo, password }),
  });
  return { status: r.status, body: await r.json() };
}

function api(ruta, token, opciones = {}) {
  return fetch(`${base}${ruta}`, {
    ...opciones,
    headers: { ...(opciones.headers ?? {}), ...(token && { Authorization: `Bearer ${token}` }) },
  });
}

function formInspeccion(campos, numFotos) {
  const fd = new FormData();
  for (const [k, v] of Object.entries(campos)) fd.append(k, String(v));
  for (let i = 0; i < numFotos; i++) fd.append('fotos', new Blob([JPEG], { type: 'image/jpeg' }), `f${i}.jpg`);
  return fd;
}

before(async () => {
  await new Promise((resolve) => {
    server = app.listen(0, () => resolve());
  });
  base = `http://127.0.0.1:${server.address().port}`;
});

after(() => {
  server.close();
  db.close();
  fs.rmSync(tmp, { recursive: true, force: true });
});

test('login: 422 con datos inválidos, 401 con credenciales incorrectas, 200 con token', async () => {
  assert.equal((await login('no-es-correo', '1')).status, 422);
  assert.equal((await login('inspector@gmail.com', 'incorrecta')).status, 401);

  const ok = await login('inspector@gmail.com', 'inspector123');
  assert.equal(ok.status, 200);
  assert.ok(ok.body.token);
  assert.equal(ok.body.carne, '1982');
  tokenInspector = ok.body.token;
  tokenSupervisor = (await login('supervisor@gmail.com', 'supervisor123')).body.token;
});

test('endpoints protegidos responden 401 sin token o con token inválido', async () => {
  for (const ruta of ['/perfil', '/tipos-inspeccion', '/inspecciones', '/inspecciones/1']) {
    assert.equal((await api(ruta)).status, 401, ruta);
    assert.equal((await api(ruta, 'token-falso')).status, 401, ruta);
  }
});

test('perfil: GET y PUT con validación 422', async () => {
  const r = await api('/perfil', tokenInspector);
  assert.equal(r.status, 200);
  assert.equal((await r.json()).correo, 'inspector@gmail.com');

  const malo = await api('/perfil', tokenInspector, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ nombre_completo: 'A', telefono: 'abc', cargo: '', zona_asignada: '' }),
  });
  assert.equal(malo.status, 422);
  const errores = (await malo.json()).errores;
  assert.deepEqual(Object.keys(errores).sort(), ['cargo', 'nombre_completo', 'telefono', 'zona_asignada']);

  const bueno = await api('/perfil', tokenInspector, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      nombre_completo: 'inspector123',
      telefono: '5555-1982',
      cargo: 'Inspector senior',
      zona_asignada: 'Zona 1',
    }),
  });
  assert.equal(bueno.status, 200);
  assert.equal((await bueno.json()).cargo, 'Inspector senior');
});

test('tipos de inspección: al menos 4 desde el backend', async () => {
  const tipos = await (await api('/tipos-inspeccion', tokenInspector)).json();
  assert.ok(tipos.length >= 4);
  tipoId = tipos[0].id;
});

test('crear inspección: validaciones 422', async () => {
  const futura = await api('/inspecciones', tokenInspector, {
    method: 'POST',
    body: formInspeccion({ sitio: 'Bodega central', tipo_id: tipoId, fecha: sumarDias(hoy(), 5), estado: 'CONFORME' }, 1),
  });
  assert.equal(futura.status, 422);
  assert.ok((await futura.json()).errores.fecha);

  const sinFotos = await api('/inspecciones', tokenInspector, {
    method: 'POST',
    body: formInspeccion({ sitio: 'Bodega central', tipo_id: tipoId, fecha: hoy(), estado: 'CONFORME' }, 0),
  });
  assert.equal(sinFotos.status, 422);

  const criticaUnaFoto = await api('/inspecciones', tokenInspector, {
    method: 'POST',
    body: formInspeccion(
      {
        sitio: 'Tablero eléctrico 3',
        tipo_id: tipoId,
        fecha: hoy(),
        estado: 'NO_CONFORME',
        severidad: 'CRITICA',
        observaciones: 'Cables expuestos y sin puesta a tierra en el tablero.',
      },
      1,
    ),
  });
  assert.equal(criticaUnaFoto.status, 422);
  assert.ok((await criticaUnaFoto.json()).errores.fotos);

  const noConformeSinObs = await api('/inspecciones', tokenInspector, {
    method: 'POST',
    body: formInspeccion(
      { sitio: 'Tablero eléctrico 3', tipo_id: tipoId, fecha: hoy(), estado: 'NO_CONFORME', severidad: 'BAJA', observaciones: 'corto' },
      1,
    ),
  });
  assert.equal(noConformeSinObs.status, 422);

  const seguimientoAntes = await api('/inspecciones', tokenInspector, {
    method: 'POST',
    body: formInspeccion(
      {
        sitio: 'Bodega central',
        tipo_id: tipoId,
        fecha: hoy(),
        estado: 'CONFORME',
        requiere_seguimiento: true,
        fecha_seguimiento: hoy(),
      },
      1,
    ),
  });
  assert.equal(seguimientoAntes.status, 422);

  const cuatroFotos = await api('/inspecciones', tokenInspector, {
    method: 'POST',
    body: formInspeccion({ sitio: 'Bodega central', tipo_id: tipoId, fecha: hoy(), estado: 'CONFORME' }, 4),
  });
  assert.equal(cuatroFotos.status, 422);
});

test('crear, listar, filtrar, detalle, aislamiento y eliminar', async () => {
  const conforme = await api('/inspecciones', tokenInspector, {
    method: 'POST',
    body: formInspeccion({ sitio: 'Extintor pasillo A', tipo_id: tipoId, fecha: hoy(), estado: 'CONFORME' }, 1),
  });
  assert.equal(conforme.status, 201);
  const c = await conforme.json();
  assert.equal(c.codigo, 'INS-1982-001');
  assert.equal(c.severidad, null);
  assert.equal(c.fotos.length, 1);

  const critica = await api('/inspecciones', tokenInspector, {
    method: 'POST',
    body: formInspeccion(
      {
        sitio: 'Tablero eléctrico 3',
        tipo_id: tipoId,
        fecha: hoy(),
        estado: 'NO_CONFORME',
        severidad: 'CRITICA',
        observaciones: 'Cables expuestos y sin puesta a tierra en el tablero.',
        requiere_seguimiento: true,
        fecha_seguimiento: sumarDias(hoy(), 7),
      },
      2,
    ),
  });
  assert.equal(critica.status, 201);
  const k = await critica.json();
  assert.equal(k.codigo, 'INS-1982-002');
  assert.equal(k.fotos.length, 2);

  // La foto es accesible por URL.
  const foto = await fetch(k.fotos[0].url);
  assert.equal(foto.status, 200);

  const todas = await (await api('/inspecciones', tokenInspector)).json();
  assert.equal(todas.length, 2);
  assert.ok(todas[0].portada_url);

  const noConformes = await (await api('/inspecciones?estado=NO_CONFORME', tokenInspector)).json();
  assert.deepEqual(noConformes.map((i) => i.codigo), ['INS-1982-002']);
  assert.equal((await api('/inspecciones?estado=OTRO', tokenInspector)).status, 422);

  // Otro usuario no ve, no consulta y no elimina inspecciones ajenas.
  assert.equal((await (await api('/inspecciones', tokenSupervisor)).json()).length, 0);
  assert.equal((await api(`/inspecciones/${k.id}`, tokenSupervisor)).status, 403);
  assert.equal((await api(`/inspecciones/${k.id}`, tokenSupervisor, { method: 'DELETE' })).status, 403);

  const detalle = await (await api(`/inspecciones/${k.id}`, tokenInspector)).json();
  assert.equal(detalle.requiere_seguimiento, true);
  assert.equal(detalle.tipo.id, tipoId);

  assert.equal((await api('/inspecciones/99999', tokenInspector)).status, 404);
  assert.equal((await api('/inspecciones/abc', tokenInspector)).status, 404);

  assert.equal((await api(`/inspecciones/${k.id}`, tokenInspector, { method: 'DELETE' })).status, 200);
  assert.equal((await api(`/inspecciones/${k.id}`, tokenInspector)).status, 404);
  assert.equal((await fetch(k.fotos[0].url)).status, 404);

  // El correlativo no se reutiliza tras eliminar.
  const otra = await api('/inspecciones', tokenInspector, {
    method: 'POST',
    body: formInspeccion({ sitio: 'Extintor pasillo B', tipo_id: tipoId, fecha: hoy(), estado: 'CONFORME' }, 1),
  });
  assert.equal((await otra.json()).codigo, 'INS-1982-003');
});
