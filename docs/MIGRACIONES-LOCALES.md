# Migraciones locales — rediseño de cuadres

Estas migraciones **solo** deben ejecutarse en una base de datos local de desarrollo.

No ejecutar en producción, ni en una VPS, ni contra `DATABASE_URL` remota.

## Archivos

- Ida: `backend/prisma/migrations/20260919080000_cash_corrections_treasury/migration.sql`
- Reversa documentada al final de este archivo.

## Qué cambia

- `cash`: versión, creador/rol, motivo de creación, snapshot original, conteo de correcciones administrativas, ventas de tesorería, excepción de transferencias, retorno de revisión, cancelación y revisiones de transferencia.
- Tablas nuevas: `correction_requests`, `cash_field_corrections`.
- `evidence`: variante (full/thumb), padre, tamaño y hash.
- `audit`: rol, campo, valores anterior/nuevo, motivo y estados.

Los cuadres existentes se rellenan con `created_by = cashier` y un snapshot original. No se borran datos.

## Cómo aplicarla en local

1. Confirmar que `backend/.env` usa un host local (`127.0.0.1` o `localhost`).
2. Desde `backend/`:

```bash
npx prisma migrate deploy
npx prisma generate
```

O, en desarrollo:

```bash
npx prisma migrate dev
```

## Cómo revertirla en local

```sql
DROP INDEX IF EXISTS "audit_record_id_idx";
DROP INDEX IF EXISTS "audit_action_id_idx";
ALTER TABLE "audit" DROP COLUMN IF EXISTS "new_status";
ALTER TABLE "audit" DROP COLUMN IF EXISTS "previous_status";
ALTER TABLE "audit" DROP COLUMN IF EXISTS "reason";
ALTER TABLE "audit" DROP COLUMN IF EXISTS "new_value";
ALTER TABLE "audit" DROP COLUMN IF EXISTS "previous_value";
ALTER TABLE "audit" DROP COLUMN IF EXISTS "field";
ALTER TABLE "audit" DROP COLUMN IF EXISTS "actor_role";

DROP INDEX IF EXISTS "evidence_owner_sha256_idx";
DROP INDEX IF EXISTS "evidence_parent_id_idx";
ALTER TABLE "evidence" DROP COLUMN IF EXISTS "sha256";
ALTER TABLE "evidence" DROP COLUMN IF EXISTS "byte_size";
ALTER TABLE "evidence" DROP COLUMN IF EXISTS "height";
ALTER TABLE "evidence" DROP COLUMN IF EXISTS "parent_id";
ALTER TABLE "evidence" DROP COLUMN IF EXISTS "variant";

DROP TABLE IF EXISTS "cash_field_corrections";
DROP TABLE IF EXISTS "correction_requests";

DROP INDEX IF EXISTS "cash_created_by_idx";
DROP INDEX IF EXISTS "cash_status_idx";
ALTER TABLE "cash" DROP CONSTRAINT IF EXISTS "cash_cancelled_by_fkey";
ALTER TABLE "cash" DROP CONSTRAINT IF EXISTS "cash_created_by_fkey";
ALTER TABLE "cash" DROP COLUMN IF EXISTS "transfer_reviews";
ALTER TABLE "cash" DROP COLUMN IF EXISTS "cancelled_by";
ALTER TABLE "cash" DROP COLUMN IF EXISTS "cancelled_at";
ALTER TABLE "cash" DROP COLUMN IF EXISTS "review_return_to";
ALTER TABLE "cash" DROP COLUMN IF EXISTS "treasury_exception_reason";
ALTER TABLE "cash" DROP COLUMN IF EXISTS "treasury_sales";
ALTER TABLE "cash" DROP COLUMN IF EXISTS "admin_correction_count";
ALTER TABLE "cash" DROP COLUMN IF EXISTS "original_snapshot";
ALTER TABLE "cash" DROP COLUMN IF EXISTS "creation_reason";
ALTER TABLE "cash" DROP COLUMN IF EXISTS "created_by_role";
ALTER TABLE "cash" DROP COLUMN IF EXISTS "created_by";
ALTER TABLE "cash" DROP COLUMN IF EXISTS "version";
```

Después, eliminar la fila correspondiente en `_prisma_migrations` solo en la base local.

## Autorización posterior

Una persona autorizada debe revisar el SQL, probarlo en un entorno de staging y, si corresponde, desplegarlo. Este trabajo no incluye ese despliegue.
