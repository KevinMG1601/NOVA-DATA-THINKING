# Migraciones

Las migraciones se escriben a mano. No uses `prisma migrate dev` contra la base de operación: puede proponer borrar objetos que existen en SQL y no en `schema.prisma`.

## `cash_one_day_per_cashier`

Índice único parcial, creado en `20261123160000_cash_day_segments`:

```sql
CREATE UNIQUE INDEX "cash_one_day_per_cashier"
  ON "cash"("branch", "date", "cashier")
  WHERE "closing_kind" = 'day';
```

Deja un solo cierre por día para cada cajero y sede. Los cuadres de jornada (`closing_kind` distinto de `day`) no entran. Prisma no expresa un índice con `WHERE`, así que no está en `schema.prisma`. Un diff no debe incluir `DROP INDEX "cash_one_day_per_cashier"`. Si aparece, no lo apliques.

## `branches.treasury_discount_cents`

La columna existe en SQL y no en `schema.prisma`. Un diff puede proponer borrarla. No la borres.
