---
name: nova-backend
description: Crea o modifica endpoints y servicios de NOVA con Zod, authz, transacciones y auditoría. Usar al tocar backend/src. No usar para migrar producción.
---

# NOVA Backend

## Propósito

API modular, mismo estilo que `modules/routes.ts`.

## Cuándo / no

Cuándo: rutas, servicios, serializers, schemas Zod. No: UI, deploy, editar SQL ya aplicado.

## Entrada

Contrato deseado, rol, sede. PRD/ARD si existen.

## Procedimiento

1. Dominio: `cuadres` | `bajas` | `catalog` | `evidence` | `notifications` | `auth`.
2. Rutas actuales en `modules/routes.ts` (delgadas).
3. AuthZ: `authenticate` + `requirePermission` / `requireBranch` / `isVisible`. Rol = SQL.
4. Modelo en `schema.prisma`. Unique cuadre: branch+date+shift+cashier.
5. Contrato estable. Códigos 400/401/403/404/409/415.
6. Zod en `validation-schemas.ts`.
7. Lógica en `*.service.ts`. `withWrite` si escribe.
8. `writeAudit` en cuadre, confirmación, corrección, gasto, baja, usuario.
9. Tests en `backend/tests/` (permiso, Zod, 409).
10. Compatibilidad con `frontend/src/services/*`.
11. Documenta breaking change; no lo hagas silencioso.

CORS hoy: GET POST DELETE OPTIONS. `PATCH /expenses/:id` existe: no asumas preflight OK.

## Inspeccionar

Servicio del dominio, `shared/access.ts`, `shared/permissions.ts`, tests hermanos.

## Rules

`20-backend`, `50-business-rules` si hay dinero, `40-security-saas` si hay authz.

## Verificación

`cd backend && npm test` (al menos el archivo nuevo) y `npm run typecheck`.

## Resultado

Endpoint o servicio + tests. Sin migrate a VPS.

## Bloqueo

Pedir omitir permiso «para probar». `organizationId` sin ADR.

## Ejemplo

Nuevo filtro en `GET /cash`: querystring + `listSerializedCash`, no SQL crudo, test de sede.
