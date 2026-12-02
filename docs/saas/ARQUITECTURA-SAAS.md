# Arquitectura SaaS propuesta — NOVA

Estado: propuesta. No implementar Prisma ni código hasta aprobación.
Baseline: `docs/BASELINE-NOVA.md`.
Fecha: 25 de octubre de 2026.

## 1. Principio

Carbones y Parrilla es el **primer tenant**, no el producto. NOVA es el producto. El código actual ya opera un restaurante con varias sedes; falta la capa que permite un segundo restaurante sin mezclar datos.

La primera entrega multiempresa debe ser aburrida y segura: misma app, mismos flujos de cuadre, un `organizationId` en cada fila sensible, y Carbones migrado como organización `carbones`.

## 2. Modelo conceptual recomendado

```
Platform
  └── Organization          (empresa cliente)
        ├── Subscription    (plan, estado, periodo)
        ├── OrganizationModule (módulos contratados)
        ├── Branch          (sede, ya existe)
        ├── Membership      (usuario ↔ empresa ↔ rol ↔ sedes)
        ├── Catalog         (productos / empleados de esa empresa)
        └── Operational data (cuadres, gastos, bajas, evidencias, reportes)
```

Identidad de persona: Firebase UID global.
Autorización de negocio: membresía por organización, no el `User.role` actual.

## 3. Entidades nuevas

### Organization

| Campo | Uso |
|---|---|
| `id` | slug estable (`carbones`) |
| `name` | nombre comercial |
| `legalName` | opcional |
| `status` | `active` / `suspended` / `onboarding` |
| `branding` | JSON diferido (fase white-label) |
| `createdAt` | auditoría |

### Membership

Un usuario Firebase puede pertenecer a varias empresas.

| Campo | Uso |
|---|---|
| `userId` | UID Firebase |
| `organizationId` | empresa |
| `role` | rol operativo de esa empresa |
| `branches` | sedes permitidas en esa empresa |
| `active` | baja lógica |
| `isOwner` | primer administrador / facturación |

Único: `(userId, organizationId)`.

### Subscription y módulos

Módulos que **ya existen** como código, no módulos futuros inventados:

| Código | Cubre hoy |
|---|---|
| `caja` | cuadres, gastos, evidencias de recaudo |
| `bajas` | pérdidas, responsables, autorización CSV |
| `reportes` | PDF y archivos guardados |
| `notificaciones` | in-app y push |
| `catalogo` | productos y empleados |
| `admin` | usuarios y sedes |

No declarar pedidos, facturación ni nómina completa: **no existen**.

`Subscription`: plan (`starter` / `operacion` / `custom`), `status`, fechas, `organizationId`.
`OrganizationModule`: `organizationId` + `module` + `enabled`.

El middleware futuro: si el módulo no está contratado, 403. Hasta entonces, Carbones tiene todos los módulos actuales encendidos.

## 4. Roles

Separar dos planos.

**Plano plataforma (NOVA ops)** — no es un rol de restaurante:

- `platform_admin`: soporte, suspensiones, ver organizaciones.
- No opera cuadres de un cliente salvo impersonación auditada (fase tardía).

**Plano organización** — se reutilizan los roles actuales:

`cajero`, `administrador`, `jefe`, `tesoreria`, `ingeniera`, `gerencia`, `org_admin`.

`superadmin` actual es peligroso para SaaS: hoy bypasea permisos globales. Hay que decidir si:

- A) se convierte en `org_admin` de Carbones, o
- B) se parte en `platform_admin` + `org_admin`.

Recomendación: **B**. Un solo `superadmin` global no es aceptable el día que exista el segundo cliente.

Permisos siguen en tabla `PERMISSIONS`, pero se evalúan contra la **membresía activa**, no contra `User.role`.

## 5. Aislamiento de datos

Toda tabla operativa recibe `organizationId` y lo exige en repositorio, no solo en el controller.

| Tabla | Cambio |
|---|---|
| `Branch` | `organizationId` + único `(organizationId, id)` o id global prefijado |
| `User` | deja de guardar `role`/`branches` como fuente de verdad |
| `Product`, `Employee` | dejan de ser globales; pasan a la organización |
| `CashClosing`, `Expense`, `Loss`, `Evidence`, `DayReport` | `organizationId` + índices `(organizationId, branch, date)` |
| `SavedReport`, `AuditLog`, `PushToken` | `organizationId` |
| Unique de cuadre | `(organizationId, branch, date, shift, cashier)` |

Regla de implementación futura: ninguna query de negocio sin `organizationId` en `where`. Tests de contrato que fallen si se omite.

`requireBranch` se convierte en `requireMembershipBranch(org, branch)`.

## 6. Alternativas de tenancy

| Opción | Cómo | Ventaja | Riesgo | Decisión |
|---|---|---|---|---|
| **A. Base compartida + `organizationId`** | una Postgres, filtro en cada query | barata, encaja con Prisma actual, Carbones migra in-place | un olvido de filtro filtra mal | **Recomendada ahora** |
| B. Schema por empresa | `tenant_carbones`, `tenant_x` | aislamiento más duro | Prisma no lo lleva bien; migraciones N veces | diferir |
| C. Base por empresa | una Postgres por cliente | aislamiento máximo | ops y backups insostenibles con el equipo actual | no |

Complemento posterior de A: Row Level Security en Postgres como red de seguridad, no como primer paso.

No mezclar A y B en la primera migración.

## 7. Seguridad

Antes o junto al primer `organizationId`:

1. Cerrar H6 (DELETE de cuadre confirmado).
2. Añadir `PATCH` a CORS o cambiar el endpoint de gastos a POST.
3. Toda request autenticada resuelve `organizationId` desde membresía, nunca desde el body del cliente sin validar.
4. Tokens de evidencia y PDF con prefijo de organización.
5. Rate-limit y Helmet se quedan; demo mode sigue bloqueado fuera de hosts locales.
6. `platform_admin` no usa el mismo bypass que el `superadmin` actual.
7. Auditoría registra `organizationId`, actor, membresía y acción.

Impersonación de soporte: fuera de Fase 0/1. Si se hace después, ticket, motivo y ventana temporal.

## 8. Auditoría

`AuditLog` gana `organizationId`. Las acciones de plataforma (`org.suspend`, `module.enable`) van a la misma tabla o a `PlatformAudit`. No borrar logs al borrar un cuadre.

## 9. Archivos

Hoy: disco VPS `/data/evidence` + id hex.

Propuesta por fases:

1. Prefijo `/{organizationId}/{id}` en el mismo disco. Mínimo cambio.
2. Object storage (S3 compatible) por organización cuando el segundo cliente tenga volumen.

PDF de reportes: hoy imprimen «Carbones y Parrilla». El nombre sale de `Organization.name` cuando exista branding; hasta entonces no se cambia en producción.

## 10. Migración de Carbones

Plan, no ejecución:

1. Crear organización `carbones` / «Carbones y Parrilla».
2. Backfill `organizationId = 'carbones'` en todas las tablas.
3. Crear membresía por cada `User` copiando `role` y `branches`.
4. Encender todos los módulos actuales.
5. Crear suscripción `custom` / `active` sin cobro.
6. Mantener Firebase UIDs.
7. Dual-read breve: si falta `organizationId`, asumir `carbones` solo en ese periodo, con métrica y fecha de corte.
8. Quitar el fallback.
9. No reescribir migraciones ya aplicadas; añadir migraciones nuevas.

No ejecutar esto en esta fase. No tocar la base `operacion`.

## 11. Onboarding de una empresa nueva

Cuando el modelo exista:

1. Alta de Organization (`onboarding`).
2. Sede inicial.
3. Owner (membresía `org_admin`).
4. Módulos del plan.
5. Invitar cajero / admin / tesorería (Firebase email).
6. Catálogo mínimo (o import CSV ya existente).
7. Checklist: primer cuadre de prueba en su propia base lógica.
8. Pasar a `active`.

Hasta que eso exista, el alta sigue siendo manual en AdminPage de Carbones.

## 12. Comparación de riesgos de la propuesta

| Decisión | Si se elige mal |
|---|---|
| Meter `organizationId` sin tests de filtro | fuga de datos entre restaurantes |
| Conservar `superadmin` global | un admin de Carbones ve al segundo cliente |
| White-label antes que aislamiento | marca nueva, mismos datos mezclables |
| Schema-per-tenant ya | se frena el producto meses por ops |
| Billing antes que membresías | se cobra algo que no se puede aislar |
| Aplicar el stash Sileo como si fuera SaaS | se pierde el trabajo de filtros de `main` |

Orden seguro: **estabilidad → gobierno Cursor → `organizationId` + membresías → módulos → branding → billing**.

## 13. Fuera de alcance hasta nueva aprobación

- Cambiar `schema.prisma`.
- Crear tablas.
- Migrar producción.
- Nuevo proyecto Firebase.
- Dominio `nova.*`.
- Pasarela de pago.
- Marketplace de módulos que no existen en el código.
