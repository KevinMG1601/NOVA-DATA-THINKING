# ARD — [nombre de la funcionalidad]

| Campo | Valor |
|---|---|
| ID | ARD-YYYYMMDD-slug |
| PRD | PRD-… |
| Estado | borrador / aprobado |
| Fecha | |

## Contexto técnico

Qué hay hoy en el código (archivos, tablas, endpoints). Enlazar el baseline si el supuesto cambió.

## Diseño

### API

Método, ruta, schema Zod, permiso.

### Frontend

Página o componente. Estado TanStack Query. Impacto móvil.

### Datos

Cambios Prisma (si los hay). Migración nueva, nunca reescribir una aplicada.

### Seguridad

`requireBranch` / futura membresía. Auditoría. Evidencias.

## Alternativas descartadas

| Opción | Por qué no |
|---|---|
| | |

## Plan de pruebas

- Unitarias:
- Contrato:
- Manual (si no hay E2E):

## Rollback

Cómo volver atrás sin `reset --hard` ni `push --force`.

## Riesgos

-
