---
name: nova-prd
description: Convierte una idea de negocio de NOVA en un PRD con alcance, roles, permisos y criterios de aceptación. Usar cuando el usuario pide un módulo nuevo, MVP, roadmap o requisitos. No usar para implementar código.
---

# NOVA PRD

## Propósito

Pasar de idea a documento verificable. Flujo: IDEA → ANÁLISIS → ALCANCE → REQUISITOS → CRITERIOS DE ACEPTACIÓN → PRD.

## Cuándo

Nueva feature, cambio de proceso, o distinguir SaaS vs Carbones.

## Cuándo no

Typo, bug localizado, o un ADR puro (eso es architect). No codear.

## Entrada

Idea o problema, usuarios mencionados, capturas si hay. Plantilla corta: `docs/templates/PRD.md`. Plantilla completa: [template.md](template.md). Destino: `docs/prd/PRD-YYYYMMDD-slug.md` solo si el usuario autoriza escribir.

## Procedimiento

1. Problema y evidencia.
2. Quién lo sufre (rol + sede). Carbones es un cliente, no «todas las empresas».
3. ¿Ya existe? (cuadres, gastos, bajas, reportes, admin).
4. Entra / no entra. Pedidos, facturas, nómina completa, billing = futuros si no hay código.
5. Requisitos funcionales y NF (móvil, auditoría, permisos).
6. Roles de `ROLES` y permisos de `PERMISSIONS`.
7. Flujos y excepciones (409 unique, 403 sede).
8. Criterios tipo checklist testeable.
9. Rellenar plantilla. No inventar decisiones: dejar «pregunta abierta».

## Inspeccionar

`docs/BASELINE-NOVA.md`, `frontend/src/app/router.tsx`, `backend/src/shared/permissions.ts`, features actuales.

## Rules

`00-nova-core`. No copies la rule: cítale.

## Verificación

PRD con ID, fuera de alcance, criterios y preguntas. Cero archivos de app.

## Resultado

PRD en `docs/prd/` o borrador en chat. Siguiente: software-architect si hay datos/API.

## Bloqueo

Falta dueño del proceso o se pide implementar multiempresa en el mismo paso.

## Ejemplo

«Módulo de pedidos sede→planta»: PRD de un flujo nuevo; marcar **no implementado**; no crear tablas.
