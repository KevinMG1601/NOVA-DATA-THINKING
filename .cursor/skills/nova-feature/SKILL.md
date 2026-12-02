---
name: nova-feature
description: Orquesta el desarrollo de una funcionalidad de NOVA desde PRD hasta handoff de deploy. Usar para features nuevas o cambios de alcance. No usar para un bug puntual ni para desplegar.
---

# NOVA Feature

## Propósito

Administrar el ciclo completo sin saltarse permisos ni docs cuando importan.

## Flujo

IDEA
→ PRD
→ DISEÑO TÉCNICO
→ TAREAS
→ DESARROLLO
→ TESTS
→ REVIEW
→ STAGING
→ APROBACIÓN
→ PRODUCCIÓN
→ DOCUMENTACIÓN.

Un fix chico no exige PRD+ADR+staging. Un módulo nuevo (pedidos, org) sí.

## Cuándo / no

Cuándo: «quiero agregar X», epic, cambio que toca API+UI. No: typo, un CSS, o «sube a prod» (nova-deployment).

## Entrada

PRD en `docs/prd/` o texto del usuario. Si no hay PRD y el cambio es estructural, primero nova-prd.

## Procedimiento

1. Consultar PRD si existe.
2. Arquitectura: schema, rutas, features. ¿Hace falta ADR? (`docs/templates/ADR.md`).
3. Módulos: `frontend/src/features/<x>`, `backend/src/modules/<x>`.
4. Plan técnico (ARD si hay contrato/datos).
5. Tareas verificables (front, back, tests, docs).
6. Antes del primer edit, cumple `05-especificacion-tecnica`: entrega la spec y no escribas código hasta que la acepten. Luego implementa **solo lo aprobado**.
7. Security-reviewer si hay authz, DELETE, evidencias, dinero.
8. Criterios de aceptación + tests.
9. Handoff a devops (checklist), **sin desplegar**.

Esta skill no despliega. Staging de Hosting **no existe**; develop VPS es solo API.

## Inspeccionar

Baseline, router, `routes.ts`, schema, permissions.

## Rules

`00-nova-core`. Front/back según archivos.

## Verificación

Plan con tareas, dueños (agentes) y criterios. Si implementaste: tests reales.

## Resultado

Plan o código del alcance + handoff. No push a `main`.

## Bloqueo

Sin ADR cuando se pide `organizationId`. Sin aprobación para tocar `operacion`.

## Ejemplo

«Filtro extra en dashboard»: plan corto, frontend-developer, nova-frontend; no convoques architect+devops.
