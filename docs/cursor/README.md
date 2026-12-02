# Cursor en NOVA

Guía corta de agentes y skills del repo. Las Rules viven en `.cursor/rules/` y no se copian aquí.

Cursor 3.27.x: agentes = `.cursor/agents/*.md`. Skills = `.cursor/skills/<nombre>/SKILL.md`.

## Agentes

| Agente | Hace | readonly |
|---|---|---|
| `product-manager` | PRD, alcance, criterios | no (solo docs) |
| `software-architect` | Diseño, ADR, tenancy | sí |
| `frontend-developer` | UI React | no |
| `backend-developer` | API / Prisma local | no |
| `qa-engineer` | Tests Vitest | no (tests) |
| `security-reviewer` | Hallazgos de seguridad | sí |
| `devops-engineer` | Checklist de release | sí |

No hay octavo orquestador. El chat principal coordina y **no** llama a todos por un bug chico.

## Skills

| Skill | Para qué |
|---|---|
| `nova-prd` | Idea → PRD |
| `nova-feature` | Ciclo de una feature (sin deploy) |
| `nova-frontend` | Cambiar UI |
| `nova-backend` | Cambiar API |
| `nova-bugfix` | Parche mínimo + regresión |
| `nova-testing` | Vitest real, no Playwright |
| `nova-security` | Auditoría |
| `nova-permissions` | Roles y `PERMISSIONS` |
| `nova-migration` | Plan de schema |
| `nova-code-review` | Review de diff |
| `nova-deployment` | Preparar release, no ejecutarlo |

## Relación

- Product Manager → nova-prd, nova-feature
- Software Architect → nova-feature, nova-migration, nova-security
- Frontend Developer → nova-frontend, nova-feature, nova-bugfix, nova-testing
- Backend Developer → nova-backend, nova-feature, nova-bugfix, nova-permissions, nova-migration, nova-testing
- QA Engineer → nova-testing, nova-bugfix, nova-code-review
- Security Reviewer → nova-security, nova-permissions, nova-code-review
- DevOps Engineer → nova-deployment, nova-code-review, nova-migration

Leer la skill (`Read` del `SKILL.md`) no autoriza infra peligrosa.

## Cómo invocar

Agente: `@product-manager` o «usa el agente frontend-developer para…».

Skill: «sigue nova-bugfix» o nómbrala; el agente debe abrir `.cursor/skills/<id>/SKILL.md`.

## Orquestación

| Pedido | Secuencia |
|---|---|
| Feature compleja | PM → Architect → Front/Back → QA → Security si hay authz → DevOps prepara |
| Bug chico | nova-bugfix → Front o Back → tests. No llames al equipo |
| Permisos | nova-permissions → Backend → Security → QA |
| Multiempresa | PM + Architect + Security. Cero migrate prod |
| Deploy | DevOps + nova-deployment. Aprobación humana. Hoy no se ejecuta |

## Contrato de handoff

Objetivo · contexto · archivos · hallazgos · cambios reales vs propuestos · pruebas (comando) · riesgos · pendientes · siguiente.

## Límites

Prohibido sin orden explícita: push, merge a main, deploy, `down -v`, force push, migrate `operacion`, secretos, MCP nuevo.

No existen en código: Organization, nómina completa, pedidos, facturas, billing.

## Crear o cambiar un agente

Archivo `.cursor/agents/<name>.md` con `name`, `description`, `model: inherit`, `readonly` si solo revisa. Description con disparadores. Ver skill interna de Cursor `create-subagent`.

## Crear o cambiar una skill

Carpeta `.cursor/skills/<name>/SKILL.md` con `name` + `description` (qué y cuándo). Cuerpo: propósito, cuándo, procedimiento, paths reales, rule a citar, bloqueo, ejemplo NOVA. Sin copiar las Rules.

## Probar la config

1. «Quiero un módulo de pedidos sede-planta» → PM + nova-prd, sin código.
2. «Dashboard roto en móvil» → frontend + nova-bugfix/frontend, conservar filtros.
3. «¿El cajero ve otra sede?» → security-reviewer, solo informe.
4. «Sedes a empresas» → architect + nova-migration, sin Prisma apply.
5. «Prepara producción» → devops, checklist, cero deploy.

La activación real en el picker de Cursor solo se confirma en una sesión interactiva.
