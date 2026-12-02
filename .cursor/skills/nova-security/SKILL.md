---
name: nova-security
description: Audita autenticación, autorización, sedes, evidencias, secretos y riesgos SaaS de NOVA. Usar en reviews de seguridad, DELETE, login o multiempresa. No asume tenancy implementado. No modifica código.
---

# NOVA Security

## Propósito

Hallazgos priorizados con evidencia. No parches silenciosos.

## Cuándo / no

Cuándo: «revisa seguridad», auth, permisos, archivos, org. No: implementar el fix (eso es backend-developer).

## Entrada

Diff, ruta o pregunta (p. ej. «¿el cajero ve otra sede?»).

## Procedimiento

Revisa en este orden:

1. Auth Firebase + `/api/me` exige `User.active`.
2. AuthZ backend (`PERMISSIONS`, `authorize`, `requirePermission`).
3. Entrada Zod; no apagar `.strict()`.
4. IDOR: `getCashRecord` / evidence por id.
5. Sede: `requireBranch`, `isVisible`, drafts.
6. Empresas: **no hay** `organizationId`. Riesgo T1, no control.
7. Evidencias disco + grant; PDF.
8. Secretos: `.env`, workflow, `firebase-admin.json`.
9. Logs: Pino sin tokens.
10. Irreversibles: DELETE cash (H6), revert, delete user.
11. PII (empleados, documentos).

Clasifica: Crítico / Alto / Medio / Bajo. Incluye escenario plausible y test que lo cerraría.

## Inspeccionar

`authenticate.ts`, `access.ts`, `permissions.ts`, `routes.ts`, `app.ts` (CORS), `evidence.access.ts`, `deleteCashDraft`.

## Rules

`40-security-saas`. No la reescribas.

## Verificación

Cada hallazgo cita archivo. `cambios: ninguno` si solo auditas.

## Resultado

Informe priorizado. Siguiente: backend-developer.

## Bloqueo

Se pide «desactiva el permiso para que funcione».

## Ejemplo

«¿Cajero ve otra sede?» → leer `isVisible` y `listSerializedCash`; si filtra por `user.branches` y `cashier === user.id`, documentar el control; probar con dos sedes en test, no en prod.
