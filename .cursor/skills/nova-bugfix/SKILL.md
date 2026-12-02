---
name: nova-bugfix
description: Corrige un error de NOVA con cambio mínimo y test de regresión. Usar para bugs de UI, API, login, cuadres o permisos. No usar para features nuevas ni para ocultar el error.
---

# NOVA Bugfix

## Propósito

Causa raíz + parche chico + test. No maquillaje.

## Cuándo / no

Cuándo: «falla X», 400, pantalla rota, cajero no envía. No: epic, rediseño, deploy.

## Entrada

Síntoma, rol, sede, payload o captura. Logs si hay.

## Procedimiento

1. Registrar síntoma (qué ve el usuario).
2. Impacto (quién, cuántos, ¿prod?).
3. Reproducir en local/demo si se puede; si no, decirlo.
4. Causa raíz (archivo + hipótesis).
5. Componentes colaterales (filtros, Zod, CORS).
6. Corrección mínima. Un fix de lógica **no** rehace el layout.
7. Test de regresión (Vitest) cuando el caso sea determinista.
8. Implementar.
9. Correr tests del área. Resultado real.
10. ¿Rompió login, cuadre, reporte?
11. Reporte: síntoma, causa, diff, tests, residual.

## Inspeccionar

El stack del error. Típicos: `validation-schemas.ts` `.strict()`, `deleteCashDraft`, `loginSession`, CORS en `app.ts`.

## Rules

`00-nova-core` + `10-frontend` o `20-backend`. Dinero: `50-business-rules`.

## Verificación

Test nuevo en verde. Typecheck si tocaste tipos.

## Resultado

Parche acotado. No módulos ajenos.

## Bloqueo

No se reproduce y no hay evidencia. Se pide «poner un 0 y ya».

## Ejemplo

Cajero 400 al enviar: `transfer_items` no está en schema — ampliar Zod y test `cash-submit-contract`, no reescribir CashCreatePage.
