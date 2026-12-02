---
name: nova-migration
description: Prepara migraciones Prisma/PostgreSQL de NOVA con SQL revisado, compatibilidad y rollback. Usar al cambiar schema.prisma. No ejecuta migraciones productivas ni edita SQL ya aplicado.
---

# NOVA Migration

## Propósito

Cambiar schema sin romper `operacion`.

## Cuándo / no

Cuándo: campo nuevo, índice, unique, diseño de `organizationId`. No: seed, ni `migrate reset` en VPS.

## Entrada

Cambio conceptual. ADR si es tenancy.

## Procedimiento

1. Leer `backend/prisma/schema.prisma` y migraciones en `backend/prisma/migrations/` (desde `20260911220000_init`).
2. Dependencias (FK Branch, User, CashClosing).
3. Datos existentes: backfill, default, no drop a ciegas. Dinero = `BigInt` centavos. Fechas = `YYYY-MM-DD` string.
4. Generar migración **local** (`prisma migrate dev`) solo si el usuario autorizó editar Prisma. Si es solo diseño, escribe el SQL propuesto.
5. Inspeccionar el SQL (locks en `cash`, `users`).
6. Probar en Docker local, no en `operacion` / `operacion_dev` VPS.
7. Backup: exigir procedimiento escrito antes de cualquier deploy de schema.
8. Rollback: migración inversa o expand/contract. Nunca `reset` en prod.
9. Deploy: API compatible con DB vieja un tiempo (expand). Esta skill no despliega.

Multiempresa: unique pasaría a `(organizationId, branch, date, shift, cashier)`. No lo implementes aquí.

## Inspeccionar

schema, última migración, `docs/MIGRACIONES-LOCALES.md`, `docs/saas/ARQUITECTURA-SAAS.md`.

## Rules

`30-database.mdc`, `60-git-deployment.mdc`.

## Verificación

SQL leído. `prisma validate` si hay schema local. Tests del modelo.

## Resultado

Plan + SQL. **migrate deploy: no ejecutado.**

## Bloqueo

Editar un `migration.sql` antiguo. `docker compose down -v`.

## Ejemplo

«Sedes a empresas»: ADR + columnas nullable + backfill `carbones` + quitar fallback. Cero apply en prod.
