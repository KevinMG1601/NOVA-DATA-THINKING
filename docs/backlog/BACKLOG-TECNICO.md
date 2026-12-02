# Backlog técnico — NOVA

Fecha: 25 de octubre de 2026.
Origen: código en `develop` @ `20e1667` y `docs/BASELINE-NOVA.md`.
Ningún ítem de este archivo está implementado por el solo hecho de listarlo.

Prioridad: P0 bloquea producción segura o el segundo cliente. P1 esta quincena. P2 después del aislamiento. P3 crecimiento.

## Fase A — Estabilidad y seguridad

| ID | Ítem | P | Depende | Criterio de aceptación |
|---|---|---|---|---|
| A1 | Cerrar H6: DELETE `/cash/:id` solo borradores (o cancelación explícita) | P0 | — | Superadmin no borra un cuadre confirmado; test de contrato; 409 claro |
| A2 | CORS: incluir `PATCH` o dejar de usar PATCH en gastos | P0 | — | `PATCH /expenses/:id` no muere en preflight; test de `app.ts` |
| A3 | IndexedDB no aborta el login (B1) | P0 | — | Fallo de persistencia se registra y el ingreso termina; test de `loginSession` |
| A4 | Restaurar o reescribir `docs/LANZAMIENTO.md` | P1 | — | El enlace del README abre un procedimiento real |
| A5 | Alinear versión frontend/backend y documentar semver | P2 | — | Una fuente de verdad o tabla en baseline |
| A6 | Decidir destino del stash Sileo/Nova | P1 | — | ADR: portar encima de filtros, o archivar el stash |

## Fase B — Organización de Cursor

| ID | Ítem | P | Depende | Criterio de aceptación |
|---|---|---|---|---|
| B1 | Aprobar e instalar `AGENTS.md` en la raíz | P1 | revisión de `docs/gobierno/AGENTS.propuesta.md` | El archivo existe y coincide con la propuesta aprobada |
| B2 | Instalar las 5 rules `.mdc` | P1 | B1 | `.cursor/rules/` con alwaysApply/globs correctos |
| B3 | Instalar skills de proyecto | P2 | B1 | `nova-deploy-safety` y `nova-cash-invariants` invocables |
| B4 | Instalar subagentes QA / security / architect / frontend | P2 | B1 | `.cursor/agents/*.md` con descriptions accionables |
| B5 | No añadir MCP hasta que haya un uso concreto | P3 | — | `mcp.json` sigue vacío o justifica cada servidor |

## Fase C — Documentación

| ID | Ítem | P | Depende | Criterio de aceptación |
|---|---|---|---|---|
| C1 | Aceptar este baseline como línea oficial | P1 | — | `docs/BASELINE-NOVA.md` referenciado en README |
| C2 | Primer ADR: tenancy compartido + `organizationId` | P1 | C1 | `docs/adr/ADR-001-tenancy.md` aceptado o rechazado por escrito |
| C3 | Primer ADR: `superadmin` vs `platform_admin` | P1 | C2 | Roles de plataforma definidos |
| C4 | Usar plantillas PRD/ARD en la próxima feature | P2 | B1 | Un PRD real en `docs/prd/` |
| C5 | Completar inventario de marca si se aprueba white-label | P3 | inventario actual | Lista de claves de storage con plan de migración |

## Fase D — Arquitectura SaaS

| ID | Ítem | P | Depende | Criterio de aceptación |
|---|---|---|---|---|
| D1 | ADR de tenancy (sin código) | P1 | C1 | Decisión A/B/C documentada |
| D2 | Diseño de Membership + Organization (ARD, sin Prisma) | P1 | D1, C3 | Campos, uniques, mapeo del `User` actual |
| D3 | Plan de backfill Carbones → `organizationId = carbones` | P1 | D2 | Pasos, dual-read, fecha de corte; **no ejecutar** |
| D4 | Contrato de query: toda lectura operativa lleva org | P2 | D2 | Lista de repositorios a tocar; tests a escribir |
| D5 | Prefijo de evidencias por organización | P2 | D3 | Diseño de path; sin mover archivos de prod aún |
| D6 | Módulos contratados sobre código existente | P3 | D3 | Tabla de módulos = features reales |
| D7 | Billing / suscripciones cobrables | P3 | D6 | Fuera de alcance hasta haber 2 tenants secos |
| D8 | White-label | P3 | D3, C5 | No antes del aislamiento |

**No empezar D3 en la base `operacion` sin orden explícita.**

## Fase E — CI/CD y staging

| ID | Ítem | P | Depende | Criterio de aceptación |
|---|---|---|---|---|
| E1 | Workflow de pruebas en PR a `develop` (sin deploy) | P1 | — | `npm test` front y back en el PR |
| E2 | Hosting de staging distinto de producción | P2 | E1 | URL de prueba; no pisa `nova.example.com` |
| E3 | Secrets de Firebase del workflow fuera del YAML | P2 | — | Build de prod lee secretos, no claves en git |
| E4 | Healthcheck de develop API en el script de deploy | P2 | — | `deploy-develop.sh` falla si :3001 no responde |
| E5 | Backup documentado de `operacion` antes de cualquier backfill | P0 (cuando D3 se autorice) | D3 | Procedimiento escrito y ensayo en `operacion_dev` |

## Fase F — Nuevas funcionalidades

Solo features que el código actual puede extender. No inventar ERP.

| ID | Ítem | P | Depende | Criterio de aceptación |
|---|---|---|---|---|
| F1 | Portar rediseño Sileo/Nova **encima** de filtros actuales | P2 | A6 | No se borran `periods.ts`, `DateRangePicker`, DataTable |
| F2 | Cerrar o documentar `DayReport` como retirado | P2 | — | UI y schema alineados; o ADR de deprecación |
| F3 | Onboarding manual de una empresa piloto (cuando D3 exista) | P3 | D3, D6 | Segunda org en `operacion_dev` sin ver datos de Carbones |
| F4 | Pedidos / facturas / nómina completa | — | producto | **No están en el sistema; no planificar como si existieran** |

## Orden recomendado

```
A1 A2 A3 → B1 B2 C1 → D1 C3 D2 → E1
         → A6 F1
D3 solo tras ADR + backup + ensayo en operacion_dev
```

## Fuera de este backlog

Implementar multiempresa, cambiar producción, merge a `main`, push, o aplicar el stash.
