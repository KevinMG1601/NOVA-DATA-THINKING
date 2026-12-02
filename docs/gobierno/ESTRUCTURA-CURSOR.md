# Estructura de gobierno Cursor — NOVA

Compatibilidad verificada con **Cursor 3.27.12** (25 de octubre de 2026).
Estado: **propuesta**. Nada de esto está instalado en el repo todavía.

## 1. Qué soporta esta versión

| Mecanismo | Ruta | ¿Sirve para NOVA? |
|---|---|---|
| Instrucciones de repo | `AGENTS.md` en la raíz | Sí. Contexto siempre visible |
| Rules | `.cursor/rules/*.mdc` (`alwaysApply` o `globs`) | Sí. Una preocupación por archivo, < 50 líneas |
| Skills de proyecto | `.cursor/skills/<nombre>/SKILL.md` | Sí. Flujos repetibles |
| Subagentes | `.cursor/agents/<nombre>.md` | Sí. QA, seguridad, arquitectura |
| MCP del proyecto | `.cursor/mcp.json` | Ya existe vacío; no añadir servidores sin necesidad |
| Hooks | `hooks.json` vía skill create-hook | Opcional, más adelante |
| Canvas | artefactos `.canvas.tsx` del IDE | Diagnósticos, no código de producto |

No usar `.cursorrules` legado. No crear skills en `~/.cursor/skills-cursor/`.

## 2. AGENTS.md propuesto

Borrador listo para copiar a la raíz cuando se apruebe: `docs/gobierno/AGENTS.propuesta.md`.

Debe decir, en corto:

- Producto actual: operación de un restaurante; NOVA es la evolución, no el estado.
- Producción solo desde `main`.
- Prohibido `docker compose down -v`, `push --force`, `reset --hard`, migraciones productivas improvisadas.
- Conservar diseño de `develop` al integrar `main`.
- No implementar multiempresa sin ADR aprobado.
- Responder en español.

## 3. Rules propuestas

Instalar solo después de aprobación, en `.cursor/rules/`.

| Archivo | `alwaysApply` / globs | Qué obliga |
|---|---|---|
| `nova-core.mdc` | always | ramas, deploy, no secretos, español |
| `nova-backend.mdc` | `backend/**/*.ts` | Zod, permisos, `requireBranch`, no query sin sede |
| `nova-frontend.mdc` | `frontend/**/*.{ts,tsx}` | no romper BrandLockup/filtros; verificar UI |
| `nova-prisma.mdc` | `backend/prisma/**` | no reescribir migraciones aplicadas; no correrlas en prod |
| `nova-branding.mdc` | `frontend/**/*.{tsx,html,ts}` | no renombrar Carbones sin inventario |

Cada rule: una preocupación, ejemplo bueno/malo, menos de 50 líneas.

## 4. Skills propuestas (proyecto)

| Skill | Cuándo | Qué hace |
|---|---|---|
| `nova-deploy-safety` | deploy, VPS, Firebase, compose | recita el camino seguro; bloquea `down -v` y hosting desde develop |
| `nova-cash-invariants` | cuadres, Zod, tesorería | unique sede+fecha+jornada+cajero; POS; claim de borrador; H6 |
| `nova-prd` | nueva funcionalidad | abre `docs/templates/PRD.md` y no codea sin criterios |
| `nova-adr` | decisión de arquitectura | abre `docs/templates/ADR.md` |
| `nova-brand-inventory` | cualquier rename de marca | lee `docs/inventario/BRANDING-CARBONES.md` |

Formato: directorio + `SKILL.md` con `name`, `description` (qué y cuándo, tercera persona). `disable-model-invocation: true` salvo las de seguridad de deploy.

## 5. Subagentes propuestos

Archivos `.cursor/agents/*.md` cuando se apruebe.

| Agente | Delegar cuando |
|---|---|
| `nova-qa` | «corre las pruebas», regresión de login/cuadre/reportes |
| `nova-security` | auth, CORS, DELETE, evidencias, secretos |
| `nova-architect` | Prisma, tenancy, ADR, aislamiento |
| `nova-frontend` | rediseño, filtros, móvil, no perder UI de develop |

No crear agentes genéricos (`helper`). La `description` debe incluir disparadores concretos.

## 6. Organización de features y tareas

```
docs/
  BASELINE-NOVA.md
  saas/ARQUITECTURA-SAAS.md
  backlog/BACKLOG-TECNICO.md
  inventario/BRANDING-CARBONES.md
  gobierno/          ← este árbol
  templates/PRD.md ARD.md ADR.md
  prd/               ← PRD-YYYYMMDD-*.md aprobados
  ard/               ← diseños técnicos
  adr/               ← decisiones (ADR-001…)
```

Ramas:

- `main` — producción.
- `develop` — integración.
- `docs/*` — solo documentos.
- `fix/*` — incidentes.
- `feat/*` — una feature con PRD.

Un PRD pequeño cabe en un PR. Multiempresa no entra en un PR «de pasada».

## 7. Qué no instalar todavía

- MCP extra.
- Hooks que commiteen solos.
- Rules que reescriban el estilo de todo el repo.
- Skills personales en el Agent Store: el gobierno debe vivir en el repositorio.
