---
name: nova-frontend
description: Estandariza cambios de UI en NOVA (React, TanStack Query, PWA, responsive). Usar al editar frontend/src. Una corrección no puede destruir el rediseño de la pantalla.
---

# NOVA Frontend

## Propósito

Cambiar UI reutilizando el sistema actual.

## Cuándo / no

Cuándo: páginas, componentes, estilos, PWA, login visual. No: endpoints, Prisma, deploy.

## Entrada

Pantalla o archivo. PRD opcional.

## Procedimiento

1. Inspeccionar el diseño actual de esa pantalla (no el de `main` por defecto).
2. Buscar en `frontend/src/components/` (DataTable, FilterBar, DateRangePicker, StatusBadge, CurrencyInput, Modal, ConfirmDialog, EmptyState, ListSkeleton, EvidenceGallery).
3. Feature en `frontend/src/features/<dominio>/`. Ruta en `app/router.tsx` si es página nueva.
4. Datos: `services/*` + `apiClient`. Keys: `queryClient` / `queryInvalidation`. No fetches sueltos.
5. Errores: mensaje en español, no `0` financiero. Carga y vacío visibles.
6. Forms: react-hook-form, no campos que Zod `.strict()` rechace.
7. Responsive y teclado. `ConfirmDialog` si es irreversible. Aplica `15-responsive-ui`: layout, formularios, tablas, modales, navegación, dashboard y área táctil. Mira el comportamiento actual en móvil y escritorio antes de cambiarlo. No rompas branding ni el diseño previo.
8. Branding: no tocar BrandLockup/paleta/fuentes sin pedido. Inventario: `docs/inventario/BRANDING-CARBONES.md`.
9. PWA: no fotos full en IndexedDB; login no depende de `queryPersist`.
10. `npm run typecheck` y tests del área. Compilar no cierra la tarea: valida responsive o declara qué tamaño no abriste. Anota riesgos visuales (overflow, tabla ancha, modal fuera de pantalla).

## Inspeccionar

La feature tocada, `index.css`, `theme/theme.tsx`, servicio HTTP.

## Rules

`15-responsive-ui.mdc` (detalle de móvil/tablet/PC), `10-frontend.mdc`, `00-nova-core.mdc`.

## Verificación

Typecheck, tests, y si hubo layout: ~390, ~768 y ≥1280 px. Si falta un tamaño, escríbelo.

## Resultado

Diff mínimo. Diseño previo intacto salvo lo pedido.

## Bloqueo

«Rediseña todo el dashboard» sin autorización. Instalar UI kit.

## Ejemplo

Dashboard «error responsive»: ajustar CSS/FilterBar; conservar `currentMonthFilters` y DataTable.
