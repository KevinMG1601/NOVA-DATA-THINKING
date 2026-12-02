# Inventario de marca Carbones

No reemplazar ninguna de estas cadenas sin un PRD de white-label y una lista de aceptación por entorno.

Conteo aproximado al 25 de octubre de 2026: referencias `Carbones` / `carbones` / `taksapp` en más de 30 archivos.

## Visible al usuario

| Archivo | Uso |
|---|---|
| `frontend/index.html` | título «Carbones & Parrilla» |
| `frontend/src/pages/LoginPage.tsx` | H1 y alt del logo |
| `frontend/src/components/BrandLockup.tsx` | wordmark «Carbones» + versión |
| `frontend/src/layouts/AppLayout.tsx` | título corto «Carbones» |
| `frontend/vite.config.ts` | PWA `name`, `short_name`, `description` |
| `backend/src/modules/cuadres/report-pdf.ts` | encabezado PDF «Carbones y Parrilla» (3 sitios) |
| `frontend/src/features/usuarios/AdminPage.tsx` | placeholder `cajero@nova.example.com` |
| `frontend/src/features/notificaciones/PushEnableCard.tsx` | URL pública |
| `frontend/src/services/pushService.ts` | mensaje de entorno |

## Claves de almacenamiento (romperías sesiones si cambian)

| Archivo | Clave |
|---|---|
| `frontend/src/config/constants.ts` | `carbones-theme`, `carbones-sidebar-collapsed`, `carbones-last-activity`, `carbones-push-token` |
| `frontend/src/utils/cashDraftStorage.ts` | `carbones-cash-draft:` |
| `frontend/src/pwa/queryPersist.ts` | `carbones-query` |
| `frontend/src/pwa/runtimeCache.ts` | `carbones-api`, `carbones-ev:` |
| `frontend/vite.config.ts` | Workbox `carbones-api`, `carbones-fonts` |
| `frontend/src/features/cuadres/CashListPage.tsx` | `carbones-cash-list-filters` |

## Infraestructura y deploy (no son branding de UI)

| Archivo | Uso |
|---|---|
| `README.md` | nombre del producto y dominios |
| `compose.yaml` / `compose.develop.yaml` | CORS, red Docker `carbones`, secretos |
| `scripts/deploy-production.sh` | `/opt/nova` |
| `scripts/deploy-develop.sh` | `/opt/nova-dev` |
| `.github/workflows/production.yml` | rsync, healthcheck, proyecto Firebase |
| `firebase.json` / `.firebaserc` | proyecto `nova-demo` |
| `frontend/package.json` | script `dev:prod` |

## Dominios y proyecto Firebase

- Web: `https://nova.example.com`
- API: `https://api.nova.example.com`
- Firebase: `nova-demo`

## Rediseño no publicado

El stash `wip rediseno local antes de filtros-y-tablas` (`backup/stash-rediseno-2026-10`) introduce título Nova, iconos `/NOVA/` y theme-color `#091523`. No está en `develop` ni en `main`. Aplicarlo ahora chocaría con filtros/tablas de producción.

## Regla

Inventariar → decidir tenant y white-label → cambiar claves con migración de storage → cambiar copy. Nunca al revés.
