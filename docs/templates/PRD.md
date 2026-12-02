# PRD — [nombre de la funcionalidad]

| Campo | Valor |
|---|---|
| ID | PRD-YYYYMMDD-slug |
| Estado | borrador / en revisión / aprobado / hecho |
| Autor | |
| Fecha | |
| Rama prevista | `develop` |
| Módulo | caja / bajas / reportes / admin / plataforma |

## Problema

Qué duele hoy, a quién, con qué evidencia (ticket, captura, métrica).

## Usuario y permiso

Rol que lo usa. Rol que no debe verlo. Si aplica a una sede o a toda la organización.

## Alcance

### Entra

-

### No entra

-

## Comportamiento

1.
2.
3.

Estados, validaciones y mensajes de error visibles.

## Datos

Tablas o campos tocados. Si exige `organizationId`. Si toca evidencias o PDF.

## Criterios de aceptación

- [ ] Flujo feliz.
- [ ] Permiso denegado (403) para un rol no autorizado.
- [ ] No mezcla sedes.
- [ ] Pruebas automatizadas nuevas o actualizadas.
- [ ] No rompe cuadre / login / reportes existentes.

## Fuera de producción hasta

Lista de entornos donde se puede probar. Prohibido: migraciones productivas sin plan.
