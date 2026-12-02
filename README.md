# Carbones · Operación

Cuadres de caja y bajas para Carbones y Parrilla. Frontend React, ingreso con Firebase Authentication del proyecto `nova-demo`, API Express y PostgreSQL.

Publicación prevista: web en Firebase Hosting (`https://nova.example.com`) y API en `https://api.nova.example.com`. Un despliegue de Hosting reemplaza la web de tareas; no lo ejecutes hasta validar el login.

La web es instalable (PWA). Tras `npm run build`, el service worker guarda el cascarón y las listas; al volver a abrir muestra lo cacheado y refresca en segundo plano. La versión aparece en el menú. Las fotos de evidencia viven en disco de la VPS (`/data/evidence`), no en Firebase Storage ni dentro de PostgreSQL.

Los avisos emergentes usan Firebase Cloud Messaging. La clave pública VAPID va en `VITE_FIREBASE_VAPID_KEY` (frontend) y `FIREBASE_VAPID_KEY` (API). En la VPS, la API envía con `firebase-admin.json`. Se activan en Notificaciones, en la web publicada; `npm run dev` no registra el service worker.

Pasos de publicación: [docs/LANZAMIENTO.md](docs/LANZAMIENTO.md).

## Qué incluye

- Cajeros: cuadre por fecha, jornada y sede (efectivo, datáfono, transferencias, gastos y evidencia).
- Administradores: revisión de ventas (manual o CSV) frente al recaudo.
- Tesorería: confirmación o corrección de la diferencia, con tope de descuento al faltante.
- Jefes y administradores: bajas con producto, unidad o kg, responsables y evidencia.
- Ingeniera: catálogo, revisión de bajas y autorización de novedades de nómina (CSV). La app no descuenta ni envía datos a un proveedor de nómina.
- Gerencia: resumen por sede. Sistemas: sedes, responsables y asignación de UID/rol.

## Desarrollo local

```sh
# Terminal 1: PostgreSQL + API
docker compose up db -d
cd backend
cp .env.example .env
npx prisma migrate deploy
SEED_DEMO=1 DEMO_MODE=1 npm run dev

# Terminal 2: frontend (demo local)
cd frontend
npm install
npm run dev
```

Abre http://127.0.0.1:5173. Vite reenvía `/api` a `http://127.0.0.1:3000`.

Para probar contra la API real, sin publicar Hosting:

```sh
cd frontend
npm run dev:prod
```

## Compilar la web

```sh
cd frontend
cp .env.production.example .env.production
# VITE_API_BASE_URL=https://api.nova.example.com
npm run build
```

El resultado queda en `frontend/dist`. Hosting reescribe `**` a `/index.html`.

## API en la VPS

Esta VPS ya tiene Nginx y certificados. No uses Caddy.

```sh
# Solo desde main. Reconstruye el contenedor api (producción).
./scripts/deploy-production.sh
curl --fail https://api.nova.example.com/healthz
```

La API de producción escucha en `127.0.0.1:3000`. PostgreSQL en `127.0.0.1:5432` (bases `operacion` y `operacion_dev`).

## Ramas: main y develop

| Rama | Qué toca | Qué no toca |
|---|---|---|
| `main` | API producción (`/opt/nova`, base `operacion`, Hosting) | la base y el contenedor de pruebas |
| `develop` | API de pruebas (`/opt/nova-dev`, base `operacion_dev`, puerto 3001) | el contenedor `api`, Hosting ni la base `operacion` |

Trabaja siempre en `develop`. Cuando esté listo: `git checkout main` y `git merge develop`, luego `./scripts/deploy-production.sh`.

```sh
# 1. Túnel hacia la API de pruebas (otra terminal)
ssh -i ~/.ssh/nova_vps_key -L 3001:127.0.0.1:3001 root@TU_VPS_IP

# 2. Subir develop (crea operacion_dev si no existe)
./scripts/deploy-develop.sh

# 3. Frontend contra esa API, no contra producción
cd frontend && npm run dev:develop
```

No uses `docker compose down -v`. No ejecutes `up --build` sin nombrar el servicio (`api` o `api-dev`).
`npm run dev:prod` y `firebase deploy --only hosting` pisan producción: no los uses en develop.

## Pruebas

```sh
cd backend && npm test && npm run build
cd frontend && npm test && npm run build
```

## Importar ventas

CSV UTF-8, comas o punto y coma, punto decimal. Ejemplo: `docs/ventas-ejemplo.csv`.

Columnas: `fecha,sede,cajero_uid,jornada,ventas`. `observacion` es opcional. Sede y cajero son identificadores, no nombres. Una fila inválida revierte todo el archivo.


# COMO SE TRABAJA 

LOCAL DEVELOP 
## 1. Solo la base local (Docker). No es la de la VPS.
```
docker compose up db -d
```

## 2. API local
```
cd backend
npx prisma migrate deploy
SEED_DEMO=1 DEMO_MODE=1 npm run dev
```

## 3. Frontend local (proxy a :3000, no a :3001)
cd frontend
1. local dev
```
npm run dev 
```
2. vps develop pruebas 
```
npm run dev:develop
```
3. vps produccion 
```
npm run dev:prod
```