---
name: nova-permissions
description: Crea o modifica permisos de NOVA en backend y frontend de forma consistente, con pruebas positivas y negativas. Usar al cambiar roles, PERMISSIONS, requireBranch o visibilidad. No implementa Membership sin ADR.
---

# NOVA Permissions

## Propósito

Un permiso = misma semántica en API y UI, testeado.

## Roles actuales

`cajero`, `administrador`, `jefe`, `tesoreria`, `ingeniera`, `gerencia`, `superadmin`.

Fuente: `backend/src/shared/types.ts` + `permissions.ts`. Copia UI: `frontend/src/utils/permissions.ts` (solo UX).

## Cuándo / no

Cuándo: «tesorería no puede X», nuevo permiso, visibilidad de borradores. No: inventar `platform_admin` en código sin ADR.

## Entrada

Capacidad, roles que sí/no, ¿por sede?

## Procedimiento

1. Localizar `PERMISSIONS`, `hasPermission` (superadmin = true siempre).
2. Definir la capacidad (`confirm_treasury_reconciliation`, etc.).
3. Roles afectados. `CASH_READ` / `LOSS_READ`.
4. Alcance sede: `requireBranch` + `isVisible` (drafts: creador o cajero).
5. Rutas: `authorize(...)` o chequeo en servicio.
6. Actualizar **las dos** tablas (back y front) si el permiso es nuevo.
7. Tests +: rol permitido. Tests −: 403 otro rol y otra sede.
8. ¿Escalamiento? No amplíes bypass de superadmin (H6).

Futuro (solo diseño): Organization + Membership + módulos. `docs/saas/ARQUITECTURA-SAAS.md`.

## Inspeccionar

`permissions.ts` (ambos), `access.ts`, `authorize.ts`, `RoleGuard.tsx`, tests `permissions` / `draft-access` / `authorize`.

## Rules

`20-backend`, `40-security-saas`.

## Verificación

403 real en test. UI oculta el botón **y** API rechaza.

## Resultado

Diff simétrico + tests. Security-reviewer si el cambio es sensible.

## Bloqueo

«Deja que superadmin borre confirmados» sin flujo auditable nuevo.

## Ejemplo

Gerencia ve reportes, no borra: `deleteSavedReport` no incluye gerencia; test negativo; UI sin botón borrar.
