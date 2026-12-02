# BASELINE-NOVA

Fecha de verificación: 25 de octubre de 2026.
Rama inspeccionada: `develop` @ `20e1667`.
Rama de este documento: `docs/nova-fase0-baseline`.
Alcance: diagnóstico y línea base. No hay cambios de frontend, backend, Prisma ni producción.

## 1. Estado y versión

| Pieza | Valor verificado |
|---|---|
| Producto en código | Carbones · Operación (marca visible) |
| Nombre de evolución | NOVA (objetivo comercial, no implementado) |
| Frontend | `operacion-frontend` **1.4.1** |
| Backend | `operacion-api` **1.4.0** |
| `main` / `origin/main` | `3479060` — ARREGLO DE INTERFAZ MOVIL DE CUADRES |
| `develop` / `origin/develop` | `20e1667` — merge de `sync/main-into-develop-2026-10` |
| Working tree | limpio de cambios rastreados; `.cursor/` sin seguimiento |
| Tenancy | un solo restaurante; no existe `Organization` |

`develop` ya contiene el trabajo de `main` (filtros, tablas, móvil) más el commit de merge. `main` no se modificó en esta fase.

## 2. Arquitectura existente

```
Navegador / PWA
  → Firebase Auth (proyecto nova-demo, email/contraseña)
  → API Express 5 (JWT de Firebase verificado con firebase-admin)
  → Prisma 6 + PostgreSQL
  → Evidencias en disco de la VPS (/data/evidence)
```

| Capa | Tecnología |
|---|---|
| Web | React 19, Vite 7, TypeScript 5.9, TanStack Query, TanStack Table, React Router 7 |
| API | Express 5, Zod 4, Helmet, CORS, rate-limit, Pino |
| Datos | Prisma 6, PostgreSQL |
| Identidad | Firebase Authentication |
| Push | Firebase Cloud Messaging + VAPID |
| PDF | PDFKit |
| Hosting web | Firebase Hosting, dominio `nova.example.com` |
| API prod | VPS `TU_VPS_IP`, `/opt/nova`, base `operacion`, puerto 3000 |
| API pruebas | `/opt/nova-dev`, base `operacion_dev`, puerto 3001 |
| CI | `.github/workflows/production.yml` solo en push a `main` |

### Modelo de datos real

Prisma no tiene empresa, membresía, módulo ni suscripción.

- `User`: `id` (UID de Firebase), un `role` global, `branches` en JSON, `active`.
- `Branch`: sedes del único restaurante.
- `Product` y `Employee`: catálogo **global**, no por sede.
- `CashClosing`, `Expense`, `Loss`, `Evidence`, `DayReport`: aislamiento por `branch`.
- `AuditLog` y `SavedReport`: sin sede obligatoria en todos los casos.
- `Evidence.data` existe en schema; el runtime escribe archivos en disco.

Aislamiento actual: lista de sedes en el usuario + `requireBranch` / `isVisible`. `superadmin` bypasea permisos de rol, no siempre el chequeo de sede.

## 3. Funcionalidades verificadas en código

Existen y tienen rutas o servicios:

1. Ingreso con Firebase y perfil `/api/me` (usuario SQL activo).
2. Dashboard con filtro de mes vigente.
3. Cuadres: borrador, envío, revisión admin, tesorería, correcciones, transferencias.
4. Gastos ligados a cuadre.
5. Bajas con responsables, revisión y autorización de nómina CSV.
6. Reportes PDF (ventas, gastos, cajeros) y archivos guardados.
7. Evidencias fotográficas.
8. Notificaciones in-app y push.
9. Administración de usuarios, sedes, productos y empleados.
10. Métricas VPS (solo superadmin).
11. PWA con caché de API y persistencia IndexedDB.

No existen, aunque el nombre NOVA lo sugiera:

- Multiempresa / Organization.
- Pedidos, facturas o inventario de compras.
- Nómina operativa (solo export CSV).
- Módulos contratables o billing.
- White-label / marca por cliente.
- Portal de onboarding de empresas.

`DayReport` tiene modelo y servicio; la UI redirige `/app/cierre-dia` a reportes. Tratarlo como código residual, no como módulo vivo.

## 4. Entornos conocidos

| Entorno | Frontend | API | Base | Cómo se toca |
|---|---|---|---|---|
| Local | `npm run dev` :5173 | `npm run dev` :3000 | Docker `db` | `SEED_DEMO=1 DEMO_MODE=1` |
| Develop VPS | `npm run dev:develop` | :3001 en VPS | `operacion_dev` | `./scripts/deploy-develop.sh` |
| Producción | Firebase Hosting | `api.nova.example.com` | `operacion` | push a `main` o `./scripts/deploy-production.sh` |

Reglas operativas vigentes en README: no `docker compose down -v`; no `up --build` sin nombrar `api` o `api-dev`; no desplegar Hosting desde `develop`.

`docs/LANZAMIENTO.md` está citado en README y **no existe**.

## 5. Gobierno Cursor verificado

Cursor instalado: **3.27.12**. Compatible con AGENTS.md, rules `.mdc`, skills de proyecto, subagentes `.cursor/agents/` y MCP.

En este repositorio, hoy:

| Pieza | Estado |
|---|---|
| `AGENTS.md` del repo | no existe |
| `.cursor/rules/` | no existe |
| `.cursor/skills/` | no existe |
| `.cursor/agents/` | no existe |
| `.cursor/mcp.json` | vacío (`mcpServers: {}`), sin seguimiento |
| Skills/agentes nuevos desde la auditoría previa | no hay en el proyecto |

El `AGENTS.md` del directorio padre pertenece al espejo ChatGPT `APP_NOMINA` y no rige este producto.

## 6. Riesgos críticos (reconfirmados)

| ID | Riesgo | Evidencia actual |
|---|---|---|
| H6 | DELETE `/cash/:id` puede borrar un cuadre que no es borrador si el actor tiene `delete_cashier_cash` (superadmin siempre lo tiene) | `deleteCashDraft` en `cuadre.service.ts` |
| P1 | CORS declara `GET, POST, DELETE, OPTIONS` y existe `PATCH /expenses/:id` | `app.ts` vs `routes.ts` |
| B1 | IndexedDB (`queryPersist` / evidencias) puede abortar la sesión de ingreso | persistencia PWA; fix de mensaje de login ya está |
| D1 | README apunta a `docs/LANZAMIENTO.md` inexistente | glob vacío |
| S1 | Workflow de producción incrusta claves públicas Firebase en YAML | `.github/workflows/production.yml` |
| T1 | No hay frontera de empresa: un bug de filtro mezcla datos el día que entre el segundo cliente | schema sin `organizationId` |
| V1 | Rediseño Sileo/Nova vive solo en stash `stash@{0}` / `backup/stash-rediseno-2026-10` | no está en `develop` ni `main` |

## 7. Deuda técnica

- Un `role` por usuario, no por empresa ni por sede.
- `User.branches` es JSON, no relación.
- Catálogo de productos global.
- `AuditLog` sin empresa ni sede sistemática.
- Evidencias en disco local de una sola VPS; no hay prefijo por tenant.
- CORS incompleto para PATCH.
- Frontend y backend con versión distinta (1.4.1 / 1.4.0).
- Marca Carbones incrustada en UI, PWA, PDF, cachés y rutas de deploy.
- `DayReport` huérfano en UI.
- Sin staging de Hosting; develop solo cubre API.
- H6 abierto a propósito en revisiones anteriores.

## 8. Decisiones pendientes (no resueltas aquí)

1. Instalar o solo proponer AGENTS.md, rules, skills y agentes.
2. Modelo de tenancy inicial: base compartida + `organizationId` (recomendado) frente a schema o base por cliente.
3. Mantener marca Carbones en producción hasta white-label, o cambiar nombre ya.
4. Portar el stash Sileo/Nova encima de filtros actuales, o descartarlo.
5. Separar `superadmin` de plataforma vs `superadmin` de restaurante.
6. Evidencias: disco VPS con prefijo, o object storage por organización.
7. Hosting de staging propio, distinto de `nova.example.com`.
8. Proyecto Firebase nuevo para NOVA vs reutilizar `nova-demo`.

## 9. Qué no se hizo en esta fase

- No se implementó multiempresa.
- No se modificó Prisma ni se corrieron migraciones.
- No se cambió frontend ni backend funcional.
- No hubo merge, push ni deploy.
- No se reemplazó el branding.
- No se aplicó el stash de rediseño.
