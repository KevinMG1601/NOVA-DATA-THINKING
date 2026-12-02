---
name: nova-testing
description: Elige y ejecuta pruebas Vitest de NOVA según el cambio (unitarias, integración, E2E de app, authz, dinero). Usar al añadir tests o validar un PR. No asume Playwright. No inventa resultados.
---

# NOVA Testing

## Propósito

La suite que **está instalada**, no la que imaginas.

## Framework real

| Área | Runner | Comando |
|---|---|---|
| Frontend | Vitest 4 | `cd frontend && npm test` / `npm run typecheck` |
| Backend | Vitest 3 | `cd backend && npm test` / `npm run typecheck` |
| E2E | `backend/tests/e2e/app.test.ts` | forma parte de `npm test` del API |

No hay Playwright ni Cypress. No instales runners.

## Cuándo / no

Cuándo: «corre las pruebas», nuevo código, regresión. No: deploy, ni resetear prod para «probar».

## Entrada

Diff o módulo. Criterios del PRD si existen.

## Procedimiento

1. Detectar framework (tabla de arriba).
2. Elegir nivel: unit (`money`, Zod), integración (`backend/tests/integration/`), E2E de app (salud Express), authz (`permissions`, `draft-access`), forms/UI helpers, reglas financieras (`report.math`, `dayCompare`), regresión del bug.
3. Carga/perf: no hay harness; no lo inventes. Márcalo pendiente.
4. Escribir o actualizar tests en el árbol existente.
5. Ejecutar el comando. Pegar totales reales (files/tests).
6. Si falla: causa, no skip.
7. Si el cambio es de UI, aplica «Revisión responsive» (manual; no hay Playwright).

## Revisión responsive

No hay herramienta visual automática. Si el diff toca pantallas, revísalas a mano en el navegador:

- Escritorio ≥1280 px, tablet ~768 px, móvil ~390 px (corte del CSS: 860 px).
- Layout, contenido visible, navegación, formularios, botones, tablas, modales, dashboard, estados de carga y error.

Regla: `15-responsive-ui`. En el informe: tamaño revisado o «no abierto». No marques la UI como validada solo porque Vitest pasó.

## Inspeccionar

`backend/tests/`, `frontend/src/**/*.test.ts`, `package.json` scripts.

## Rules

`00-nova-core` (no afirmar pases no corridos). UI: `15-responsive-ui`.

## Verificación

Salida del proceso. Si no corriste, escribe «no ejecutado».

## Resultado

Tabla prueba / objetivo / resultado / evidencia.

## Bloqueo

Pedir datos de `operacion`. Borrar test rojo.

## Ejemplo

Cambio en `confirmCash`: unit del estado + 403 tesorería + no tocar E2E de Playwright (no existe).
