# InspectaApp — Sistema de Inspecciones con Evidencia Fotográfica

Universidad Da Vinci de Guatemala · Desarrollo de Aplicaciones Móviles · Evaluación final
Estudiante: Jhónatan · Carné **202401982** (últimos 4 dígitos: **1982**)

Aplicación móvil híbrida (Ionic + Angular + Capacitor) para un inspector de campo, con backend propio
(Node.js + Express + SQLite) desplegado en AWS EC2.

| Recurso | Valor |
|---|---|
| API en producción | `https://184-197-188-199.sslip.io` (AWS EC2 us-east-1, IP elástica 184.197.188.199) |
| Usuario de prueba | `inspector@gmail.com` / `inspector123` |
| Segundo usuario (aislamiento) | `supervisor@gmail.com` / `supervisor123` |

## Estructura del repositorio

```
InspectaApp/          App Ionic (Angular standalone) + Capacitor + carpeta android/
  src/app/core/       models, services, interceptor, guards, validators
  src/app/pages/      login, perfil, inspecciones, inspeccion-form, inspeccion-detalle
backend/              API REST (Express 5 + SQLite nativo de Node.js)
  src/routes/         auth, perfil, tipos, inspecciones
  test/               pruebas de endpoints (node --test)
deploy/               scripts de despliegue en AWS EC2 (Node 24 + Caddy con HTTPS)
```

## Elementos de personalización

| Elemento | Implementación |
|---|---|
| Código `INS-1982-NNN` | Lo genera el backend (`backend/src/routes/inspecciones.js`) con un correlativo **por usuario** guardado en `usuarios.ultimo_correlativo`; no se reutiliza aunque se eliminen inspecciones. |
| Identidad visual | El `ion-toolbar` del listado muestra el nombre del inspector autenticado y `Carné 1982` (`pages/inspecciones/inspecciones.page.html`). |
| Color primario | Verde azulado `#0F766E` en `src/theme/variables.scss` (con `rgb`, `contrast`, `shade` y `tint`). |
| Catálogo de tipos | 6 tipos en la tabla `tipos_inspeccion`, servidos por `GET /tipos-inspeccion`; el `ion-select` se llena desde el backend. |

## Requerimientos y dónde se cumplen

**1. Autenticación y perfil (template-driven)**
- Login con `ngModel`, `#correoCtrl="ngModel"`, `#loginForm="ngForm"`, validadores `required`, `email`, `minlength` y mensajes bajo cada campo; botón deshabilitado con `loginForm.invalid` — `pages/login`.
- Token JWT guardado con **Capacitor Preferences** — `core/services/auth.service.ts`.
- `HttpInterceptor` funcional que agrega `Authorization: Bearer <token>` y cierra la sesión ante un 401 — `core/interceptors/auth.interceptor.ts`.
- **Functional guard** `authGuard` (redirige a `/login` si no hay sesión válida o el token expiró) — `core/guards/auth.guard.ts`.
- Perfil (nombre completo, teléfono, cargo, zona) cargado y actualizado contra el backend — `pages/perfil`.
- Cerrar sesión elimina el token de Preferences y regresa al login.
- `ion-loading` y `ion-toast` según la respuesta del backend — `core/services/ui.service.ts`.

**2. Formulario reactivo (Typed Reactive Forms)** — `pages/inspeccion-form`
- `FormBuilder` con la interfaz tipada `InspeccionFormControls` (`FormControl<string>`, `FormControl<Estado | null>`, …).
- Validadores personalizados (`core/validators/inspeccion.validators.ts`):
  - de control: `fechaNoFuturaValidator` (fecha de inspección no futura);
  - de grupo: `seguimientoPosteriorValidator` (fecha de seguimiento posterior a la de inspección);
  - `cantidadFotosValidator(min, max)` para la evidencia.
- Validación condicional con `valueChanges` + `setValidators/clearValidators` + `updateValueAndValidity()`:
  - **No conforme** → aparece *Severidad* (obligatoria) y *Observaciones* pasa a obligatoria con mínimo 20 caracteres;
  - **Severidad Crítica** → mínimo 2 fotografías;
  - **Requiere seguimiento** → se habilita la fecha de seguimiento (obligatoria).
- Errores visibles solo si el control está `touched` o `dirty`; botón Guardar deshabilitado mientras el formulario sea inválido.
- Al guardar, un `ion-alert` muestra el código generado (`INS-1982-NNN`) y se regresa al listado, que se recarga en `ionViewWillEnter`.

**3. Evidencia fotográfica** — `core/services/camara.service.ts`
- `@capacitor/camera` (`Camera.takePhoto`), sin `<input type="file">`.
- Permisos: `checkPermissions()` / `requestPermissions({ permissions: ['camera'] })`; si se niegan, un `ion-alert` explica cómo habilitarlos. Permiso `CAMERA` declarado en `AndroidManifest.xml`.
- Entre 1 y 3 fotos (2 a 3 si la severidad es Crítica); vista previa en miniatura; eliminar o volver a tomar cada foto.
- Optimización: `quality: 60`, `targetWidth: 1280`, `targetHeight: 1280`. En Capacitor Camera 9, `getPhoto` está obsoleto y su reemplazo `takePhoto` usa `targetWidth`/`targetHeight` en lugar de `width`/`height`; cumplen la misma función.

**4. Listado** — `pages/inspecciones`
- `ion-card` con código, sitio, tipo, fecha y miniatura de la primera foto.
- `ion-chip` verde (Conforme) / rojo (No conforme) y un segundo chip con la severidad.
- `ion-segment` (Todas / Conformes / No conformes) que consulta `GET /inspecciones?estado=`.
- `ion-searchbar` que filtra por nombre del sitio o código.
- `ion-refresher`, skeletons de carga, estado vacío y `ion-fab` para crear.

**5. Detalle** — `pages/inspeccion-detalle`
- Ruta `/inspecciones/:id` (el `id` llega como `input()` con `withComponentInputBinding`).
- Toda la información, galería con `ion-grid` y foto ampliada en `ion-modal`.
- Eliminar con confirmación `ion-alert`.
- Id inexistente (404) o ajeno (403): toast y regreso al listado.

**6. Backend** — `backend/`

| Método | Ruta | Respuestas |
|---|---|---|
| POST | `/auth/login` | 200 `{ token, usuario }` · 401 credenciales · 422 datos inválidos |
| GET | `/perfil` | 200 · 401 |
| PUT | `/perfil` | 200 · 401 · 422 |
| GET | `/tipos-inspeccion` | 200 · 401 |
| POST | `/inspecciones` (multipart) | 201 con `codigo` · 401 · 422 |
| GET | `/inspecciones?estado=CONFORME\|NO_CONFORME` | 200 · 401 · 422 |
| GET | `/inspecciones/:id` | 200 · 401 · 403 ajena · 404 |
| DELETE | `/inspecciones/:id` | 200 · 401 · 403 ajena · 404 |

- Todos los endpoints (excepto login) validan el JWT en `middleware/auth.js`.
- Base de datos SQLite con las tablas `usuarios`, `tipos_inspeccion`, `inspecciones` y `fotografias` (claves foráneas; `ON DELETE CASCADE` de inspección a fotografías).
- Las fotos se guardan en disco (`uploads/`) con nombre UUID y se sirven en `https://<api>/uploads/<archivo>.jpg`.
- El backend repite todas las reglas del formulario (fecha no futura, severidad, observaciones, seguimiento y cantidad de fotos), así que un cliente que se salte la app no puede guardar datos inválidos.

```
usuarios (1) ──< inspecciones >── (1) tipos_inspeccion
                     │
                     └──< fotografias
```

## Decisión: fotos en multipart/form-data (no base64)

Las fotografías se envían como **multipart/form-data** (campo `fotos`, hasta 3 archivos) junto con los
campos de la inspección en una sola petición `POST /inspecciones`:

1. **Menor tamaño**: base64 aumenta cerca de un 33 % el peso de cada imagen; con 3 fotos eso es tráfico
   móvil extra sin ningún beneficio.
2. **Menos memoria en el dispositivo**: no hay que convertir la imagen a una cadena gigante dentro del
   WebView; la app lee el archivo local como `Blob` (`fetch(webPath)`) y lo adjunta al `FormData`.
3. **Almacenamiento directo**: el backend (Multer) escribe el binario en disco tal cual, valida tipo MIME
   y tamaño (máx. 5 MB por foto) y no necesita decodificar base64.
4. **Estándar HTTP**: es el formato pensado para subir archivos y se prueba fácilmente con curl o Postman.

## Ejecutar en local

```bash
# Backend (Node.js 22.13 o superior; se usa el módulo nativo node:sqlite)
cd backend
npm install
npm test          # pruebas de endpoints, códigos HTTP y aislamiento por usuario
npm start         # http://localhost:3000

# App
cd InspectaApp
npm install
npx ng serve --port 8100    # http://localhost:8100 (usa environment.ts → localhost:3000)
```

## Generar el APK de depuración

`src/environments/environment.prod.ts` apunta al backend desplegado.

```bash
cd InspectaApp
npx ng build                # build de producción en www/
npx cap sync android
npx cap open android        # Android Studio → Build → Build APK(s)
# o por consola: cd android && gradlew assembleDebug
# APK: android/app/build/outputs/apk/debug/app-debug.apk
```

> La ruta del proyecto contiene caracteres no ASCII (`Jhónatan`), por eso `android/gradle.properties`
> incluye `android.overridePathCheck=true`.

## Despliegue del backend (AWS EC2)

- Instancia EC2 con Amazon Linux 2023, IP elástica y grupo de seguridad con los puertos 22, 80 y 443.
- `deploy/servidor-setup.sh` instala Node.js 24, deja el API como servicio `systemd` y usa **Caddy** como
  proxy inverso con **HTTPS automático** (Let's Encrypt) sobre el dominio `<ip-con-guiones>.sslip.io`.
- `deploy/desplegar.sh <ip> <llave.pem>` empaqueta el backend, lo sube y ejecuta la configuración.
- La base de datos y las fotos quedan en `/opt/inspecta/backend/{data,uploads}` (volumen EBS persistente).
