# Plan del módulo de Nómina · Carbones y Parrilla

> Informe de planeación. Fecha: 2026-11-20. Rama base: `develop`.
> Nada de esto está implementado todavía; es la propuesta para revisarla y aprobarla antes de escribir código.

---

## 0. Resumen ejecutivo

El módulo de nómina se construye **encima de lo que la app ya tiene** (sedes, empleados, roles, auditoría, evidencias, notificaciones, PDF, bajas y cuadres). La idea central:

1. **Cada sede tiene cortes de nómina** (ej. 1–15 y 16–fin de mes).
2. **Administradores y jefes de área** (Servicio, Cocina) llenan una **planilla tipo Excel**: filas = empleados activos, columnas = días del corte. En cada celda ponen el horario trabajado o la novedad (incapacidad, vacaciones, licencia, descanso, falta, etc.).
3. **Gestión Humana** tiene un **panel de tareas**: cada novedad que requiere trámite (incapacidad, licencia, ingreso, retiro…) crea una tarea que se asigna a una persona (ej. "la encargada de incapacidades" la radica ante la EPS/ARL, hace el recobro y la aprueba para nómina).
4. **Descuadres de caja y bajas** entran solos al corte como descuentos, a partir de lo que ya confirmó Tesorería y autorizó Ingeniería.
5. **Nómina** solo puede liquidar cuando todo el corte está **completo y verificado**. Entonces genera:
   - Archivo plano para **Siigo** (fase actual).
   - **Desprendibles de pago** en PDF enviados por correo.
   - **Archivo plano para el banco** (dispersión de pagos).
   - Más adelante: **nómina electrónica directo a la DIAN** desde la app.

Se propone hacerlo en **6 fases**, entregando valor desde la fase 1 (la planilla por sede), sin esperar a la DIAN.

---

## 1. Revisión de la estructura actual de la app

### 1.1 Stack

| Capa | Tecnología |
|---|---|
| Frontend | React 19 + Vite 7, React Router 7, TanStack Query, TanStack Table, react-hook-form, PWA (vite-plugin-pwa) |
| Backend | Node + Express 5, TypeScript, Zod, Prisma 6, PostgreSQL |
| Auth | Firebase Authentication (ID token) + modo demo |
| Archivos | Evidencias en disco de la VPS (`/data/evidence`), miniaturas con `sharp` |
| PDF | `pdfkit` (ya se usa en `report-pdf.ts`) |
| Notificaciones | Tabla de eventos (auditoría) + Firebase Cloud Messaging (push) |
| Despliegue | Docker Compose en VPS (`api` producción / `api-dev` develop), Hosting en Firebase, GitHub Actions `production.yml` |

### 1.2 Organización del backend (`backend/src`)

```
config/        database, env, firebase, logger
middleware/    authenticate, authorize, validate, error-handler, request-id
shared/        access (requireRole/requireBranch), permissions, money, dates, errors, types, transaction
modules/
  routes.ts               ← todas las rutas en un solo archivo (384 líneas)
  validation-schemas.ts   ← esquemas Zod
  cuadres/                ← cuadres de caja, correcciones, reportes, PDF (el módulo más grande)
  bajas/                  ← bajas + autorización para nómina + payroll.csv
  catalog/                ← sedes, empleados, productos, importaciones CSV
  evidence/, audit/, notifications/, users/, auth/, system/
```

### 1.3 Organización del frontend (`frontend/src`)

```
app/router.tsx   rutas lazy bajo /app/...
features/        cuadres, bajas, gastos, reportes, usuarios, productos, notificaciones, sistema
components/      DataTable, FilterBar, DateRangePicker, Modal, EvidenceUploader, StatusBadge…
hooks/           useAuth, useBranchSyncedFilters, useMediaQuery…
services/        apiClient, authService, cashClosingService
```

### 1.4 Convenciones que el módulo de nómina debe respetar

- **Dinero en centavos** `BigInt` (`priceCents`, `discountCents`…). Usar `shared/money.ts`.
- **Fechas como** `String` **ISO** (`YYYY-MM-DD` y `nowIso()`), validadas con `validDate`.
- **IDs** con `hexId()`.
- **Estados como textos en español** (`'Revisado y confirmado por tesorería'`, `'Autorizada para exportar'`).
- **Toda escritura pasa por** `writeAudit` (tabla `audit`), que además alimenta notificaciones.
- **Acceso por sede**: `requireBranch(user, branch)`; por rol: `requireRole` / `requirePermission` (`shared/permissions.ts`).
- **CSV seguro**: ya existe `csvSafe()` en `bajas/baja.service.ts` (evita inyección de fórmulas). Reutilizarlo.
- **Bloqueos de concurrencia**: `pg_advisory_xact_lock` (`lockBranchDay`). Útil para bloquear el corte al cerrarlo.

### 1.5 Lo que ya existe y sirve para nómina

| Ya existe | Cómo se aprovecha |
|---|---|
| `Employee` (nombre, sede, cargo, zona Servicio/Cocina, documento, contrato Siigo, activo) | Base del maestro de empleados. Se amplía. |
| `Branch` | Los cortes y la planilla son por sede. |
| Rol `jefe` y campo `zone` del empleado | Jefe de Servicio / Jefe de Cocina ven solo su área. |
| Bajas con `allocations` por empleado y `payrollStatus = 'Autorizada para exportar'` | Se convierten automáticamente en **descuentos** del corte. |
| Cuadres con `difference`, `discountCents` y `cashierChargeCents()` en `report.math.ts` | El faltante confirmado por Tesorería se vuelve **descuento automático** al cajero. |
| `payroll.csv` (bajas) | Se reemplaza/absorbe por la exportación general de nómina. |
| Evidencias en disco | Soportes de incapacidades, licencias, cartas de renuncia, etc. |
| `pdfkit` | Desprendibles de pago. |
| Notificaciones + push | Avisar tareas asignadas, cortes por cerrar, rechazos. |
| Auditoría | Trazabilidad legal de cada cambio en la planilla. |

### 1.6 Brechas detectadas (hay que resolverlas antes o durante la fase 1)

1. **El cajero es un** `User`**, no un** `Employee`**.** Los cuadres guardan `cashier` = id de usuario. Para descontar descuadres en nómina hay que **vincular** `User.employeeId → Employee.id`. Sin eso, el descuento automático no sabe a qué empleado aplicar.
2. `Employee` **no tiene datos de nómina**: salario, tipo de contrato, fecha de ingreso, EPS, AFP, ARL/riesgo, caja, banco, cuenta, correo, etc.
3. **Un usuario tiene un solo rol** (`User.role`). Gestión Humana y Nómina necesitan roles nuevos, y probablemente "sub-funciones" (ej. encargada de incapacidades). Se propone combinar **rol + permisos/funciones asignables** (ver §3).
4. **El jefe no tiene área asignada.** Hoy `jefe` ve toda la sede. Hay que agregar `User.areas` (ej. `['Cocina']`).
5. `routes.ts` **concentra todas las rutas.** Recomiendo que nómina tenga su propio router (`modules/nomina/nomina.routes.ts`) montado en `routes.ts`, para no seguir creciendo ese archivo.
6. **Datos sensibles**: cédulas, salarios y cuentas bancarias. Hay que limitar quién los ve (no todos los administradores deberían ver salarios) y considerar cifrado a nivel de columna para número de cuenta.
7. **No hay envío de correo** (no hay SMTP ni proveedor). Se necesita para desprendibles.

---

## 2. Visión general del módulo

### 2.1 Diagrama del flujo completo

```
          ┌──────────────────────── CORTE DE NÓMINA (por sede) ────────────────────────┐
          │                                                                            │
  Sistema │  Abre el corte automáticamente (ej. día 1 y día 16)                        │
          │        │                                                                   │
 Admin /  │        ▼                                                                   │
 Jefes    │  PLANILLA (tipo Excel): empleado × día → horario o novedad                 │
 de área  │        │  · Jefe de Cocina llena Cocina, Jefe de Servicio llena Servicio   │
          │        │  · Novedades con trámite generan TAREAS para Gestión Humana       │
          │        ▼                                                                   │
          │  "Enviar planilla" (por área) → Admin de sede revisa → "Cerrar sede"       │
          │                                                                            │
 Gestión  │  PANEL DE TAREAS: incapacidades, licencias, vacaciones, ingresos, retiros  │
 Humana   │        · Asigna responsable · radica · adjunta soportes · aprueba/rechaza │
          │        ▼                                                                   │
          │  "Verificar corte" (todas las tareas cerradas, todas las sedes cerradas)  │
          │                                                                            │
 Automát. │  DESCUENTOS: descuadres confirmados por Tesorería + bajas autorizadas      │
          │                                                                            │
 Nómina   │  PRELIQUIDACIÓN → revisión → LIQUIDAR                                      │
          │        ├─► Archivo plano Siigo                                             │
          │        ├─► Archivo plano banco (dispersión)                                │
          │        ├─► Desprendibles PDF por correo                                    │
          │        └─► (fase 6) Nómina electrónica DIAN                                │
          └────────────────────────────────────────────────────────────────────────────┘
```

### 2.2 Submódulos

| # | Submódulo | Usuarios | Para qué |
|---|---|---|---|
| A | Maestro de empleados (ampliado) | Gestión Humana, Nómina | Datos laborales, salariales, seguridad social y bancarios |
| B | Configuración de nómina | Nómina, Superadmin | Calendario de cortes, horarios, tipos de novedad, parámetros legales (SMMLV, recargos, festivos) |
| C | Planilla de novedades por sede | Administradores, Jefes de área | Cuadrícula tipo Excel del corte |
| D | Panel de Gestión Humana (tareas) | Gestión Humana y sus analistas | Trámite y aprobación de novedades |
| E | Descuentos automáticos | Sistema (lectura: Nómina, Tesorería) | Descuadres y bajas al corte |
| F | Liquidación | Nómina | Cálculo de devengados, deducciones, neto |
| G | Salidas | Nómina | Siigo, banco, desprendibles, DIAN |
| H | Reportes y auditoría | Gerencia, GH, Nómina | Ausentismo, horas extra, costo por sede, historial |

---

## 3. Roles y permisos

### 3.1 Roles nuevos

| Rol | Descripción |
|---|---|
| `gestion_humana` | Líder de GH. Ve todas las sedes, crea/edita empleados, asigna tareas, verifica el corte. |
| `analista_gh` | Persona de GH que recibe tareas (incapacidades, contratación, retiros…). Solo ve sus tareas y lo necesario para resolverlas. |
| `nomina` | Liquida, exporta a Siigo/banco, envía desprendibles, transmite a la DIAN. |

Roles existentes que cambian:

| Rol | Cambio |
|---|---|
| `administrador` | Ve y llena la planilla de **todas las áreas** de su(s) sede(s). Cierra la sede. **No ve salarios.** |
| `jefe` | Llena la planilla **solo de su área** (`User.areas`: Servicio, Cocina, …). Envía su área a revisión. |
| `tesoreria` | Sin cambio; sus confirmaciones alimentan los descuentos. Puede consultar los descuentos generados. |
| `ingeniera` | Sigue autorizando bajas; ya no descarga `payroll.csv` aparte (pasa a la liquidación). |
| `gerencia` | Solo lectura: costos y reportes por sede. |

### 3.2 Funciones asignables (para el panel de GH)

En vez de crear un rol por cada tarea, se crea una tabla de **funciones** que GH asigna a usuarios:

| Función | Tareas que recibe |
|---|---|
| `incapacidades` | Validar, radicar ante EPS/ARL, hacer seguimiento al recobro, aprobar para nómina |
| `licencias` | Licencias remuneradas, no remuneradas, maternidad, paternidad, luto, calamidad |
| `vacaciones` | Validar saldo de días, aprobar solicitudes |
| `contratacion` | Ingresos: documentos, afiliaciones (EPS, AFP, ARL, caja), contrato |
| `retiros` | Renuncias, terminaciones, paz y salvo, liquidación final, desafiliaciones |
| `descargos` | Faltas injustificadas, procesos disciplinarios |

Una tarea se asigna automáticamente al usuario que tenga la función (round-robin o al único que la tenga), y GH puede reasignarla.

### 3.3 Permisos nuevos en `shared/permissions.ts`

```ts
view_payroll_grid:        ['administrador', 'jefe', 'gestion_humana', 'nomina'],
edit_payroll_grid:        ['administrador', 'jefe'],
close_branch_period:      ['administrador'],
manage_employees:         ['gestion_humana'],
view_salaries:            ['gestion_humana', 'nomina'],
assign_hr_tasks:          ['gestion_humana'],
resolve_hr_tasks:         ['gestion_humana', 'analista_gh'],
verify_period:            ['gestion_humana'],
configure_payroll:        ['nomina'],
liquidate_period:         ['nomina'],
export_payroll:           ['nomina'],
send_payslips:            ['nomina'],
transmit_dian:            ['nomina'],
reopen_period:            ['superadmin'],
```

---

## 4. Ciclo de vida del corte de nómina

### 4.1 Estados del corte (`PayrollPeriod`)

Un **corte** es global para la empresa (ej. "Noviembre 2026 · 1ª quincena") y tiene un **sub-estado por sede** (`PayrollPeriodBranch`).

```
Corte (empresa)
  Programado → Abierto → En verificación GH → Verificado → Preliquidado → Liquidado → Pagado → Transmitido DIAN
                                                                     ↘ (reabrir solo superadmin, con motivo)

Sede dentro del corte
  Abierta → Áreas enviadas → Cerrada por administrador → Devuelta (por GH) → Cerrada…
```

Reglas:

- El corte se **abre solo** (tarea programada) en la fecha de inicio. Se puede ir llenando día a día durante la quincena.
- Las celdas de **días futuros** se pueden prellenar con el horario programado (turnos planeados) pero se marcan como "programado" hasta que pasa el día.
- **Fecha límite de cierre de sede** configurable (ej. día 15 a las 23:59 + 1 día de gracia). Pasado el límite, notificación push al administrador y a GH.
- GH solo puede **verificar** cuando: todas las sedes están cerradas **y** no quedan tareas bloqueantes abiertas para ese corte.
- Nómina solo puede **liquidar** un corte **Verificado**.
- Una vez **Liquidado**, la planilla queda de solo lectura. Cualquier cambio posterior se registra como **ajuste para el siguiente corte** (no se toca el pasado), igual que hace la DIAN con notas de ajuste.

### 4.2 Calendario de cortes

Configurable por empresa (y opcionalmente por sede):

| Frecuencia | Ejemplo |
|---|---|
| Quincenal (recomendado) | 1–15 y 16–último día |
| Mensual | 1–último día |
| Semanal / catorcenal | Para el futuro, si se necesita |

> **Importante (DIAN):** aunque se pague quincenal, la nómina electrónica se reporta **mensual**: un documento por empleado por mes, que agrupa las dos quincenas. El diseño lo contempla desde el inicio.

---

## 5. Submódulo C · Planilla de novedades por sede (la "hoja de Excel")

### 5.1 Cómo se ve

```
Sede: Carbones Norte · Corte: 1–15 Nov 2026 · Área: [Todas ▾]      Estado: Abierta   [Enviar área]
┌────────────────────┬──────┬──────┬──────┬──────┬──────┬─────┬──────┬────────────────────┐
│ Empleado           │ Sá 1 │ Do 2 │ Lu 3 │ Ma 4 │ Mi 5 │ ... │ Sá15 │ Resumen            │
├────────────────────┼──────┼──────┼──────┼──────┼──────┼─────┼──────┼────────────────────┤
│ COCINA                                                                                   │
│ Pérez Juan · Cocinero│ T1  │  D   │ T1   │ INC  │ INC  │ ... │  T2  │ 11 lab · 2 INC · 2D│
│ Gómez Ana · Auxiliar │ T2  │ T2*F │  D   │ VAC  │ VAC  │ ... │  T1  │ 10 lab · 1 Fest    │
│ SERVICIO                                                                                 │
│ Ruiz Luis · Mesero   │ T3  │ T3   │  D   │ LNR  │ T3+2 │ ... │  RET │ Retiro 15/11       │
└────────────────────┴──────┴──────┴──────┴──────┴──────┴─────┴──────┴────────────────────┘
 T1/T2/T3 = horarios · D = descanso · INC = incapacidad · VAC = vacaciones · LNR = licencia no remunerada
 +2 = 2 horas extra · *F = domingo/festivo trabajado · RET = retiro
```

- **Filas**: empleados activos de la sede en el corte (incluye a quien ingresó o se retiró dentro del corte, con los días fuera de contrato bloqueados en gris).
- **Columnas**: cada día del corte. Domingos y festivos resaltados (tabla de festivos de Colombia en configuración).
- **Agrupado por área** (Servicio, Cocina, …). El jefe solo ve y edita su área; el administrador ve todo.
- **Columna resumen**: días laborados, descansos, novedades, horas extra, recargos (calculados en vivo).
- **Celda con color** según el tipo de novedad; ícono si tiene soporte adjunto; ícono de reloj si la tarea de GH está pendiente; check verde cuando GH la aprobó.

### 5.2 Interacción tipo Excel

- Seleccionar celda y **escribir el código** (`T1`, `D`, `INC`…) con autocompletado.
- **Arrastrar / Shift+clic** para seleccionar un rango (ej. INC del 4 al 8) y aplicar la misma novedad.
- **Copiar y pegar** (Ctrl+C / Ctrl+V), incluso desde un Excel real.
- **"Copiar semana anterior"** / **"Aplicar turno programado"** para no llenar a mano lo repetitivo.
- Clic en celda abre **panel lateral** con detalle: horario exacto (entrada/salida), horas extra, observación, adjuntar soporte.
- **Guardado automático** por celda (con indicador de guardado y control de versión para que dos personas no se pisen; el backend responde 409 si la celda cambió).
- **Móvil**: la cuadrícula no cabe; en celular se muestra **por empleado** (lista de días) o **por día** (lista de empleados), igual a como se resolvió en cuadres.
- **Validaciones en vivo**:
  - No más de X días seguidos sin descanso (alerta, no bloqueo).
  - Horas extra por encima del máximo legal (2 diarias / 12 semanales) → alerta.
  - Novedad que solapa con otra (ej. vacaciones dentro de una incapacidad) → bloqueo.
  - Celda vacía en día pasado → no deja enviar el área.

### 5.3 Catálogo de horarios (configurable por sede)

| Código | Nombre | Entrada | Salida | Descanso | Horas | Nocturnas |
|---|---|---|---|---|---|---|
| T1 | Mañana | 06:00 | 14:00 | 0:30 | 7.5 | 0 |
| T2 | Tarde | 14:00 | 22:00 | 0:30 | 7.5 | calculadas |
| T3 | Partido | 11:00–15:00 / 18:00–22:00 | | | 8 | calculadas |
| D | Descanso | — | — | — | 0 | — |

Las horas nocturnas, extra y recargos **se calculan solas** a partir de la hora de entrada/salida y de los parámetros legales (ver §9). El jefe no tiene que saber de recargos: solo pone el horario.

### 5.4 Catálogo de novedades

| Código | Novedad | ¿Pagada? | ¿Requiere soporte? | ¿Genera tarea GH? | Quién la registra |
|---|---|---|---|---|---|
| T* | Horario trabajado | Sí | No | No | Jefe / Admin |
| D | Descanso | Sí (compensatorio) | No | No | Jefe / Admin |
| HE | Horas extra (diurna, nocturna, dominical) | Sí + recargo | No | Opcional (aprobación) | Jefe / Admin |
| F | Falta injustificada | No (descuenta día + dominical) | No | Sí (`descargos`) | Jefe / Admin |
| INC-EG | Incapacidad enfermedad general | Sí (según días) | **Sí** | **Sí** (`incapacidades`) | Jefe / Admin |
| INC-AT | Incapacidad accidente de trabajo / ARL | Sí 100% | **Sí** | **Sí** (`incapacidades`) | Jefe / Admin |
| LMA | Licencia de maternidad | Sí (EPS) | **Sí** | **Sí** | GH |
| LPA | Licencia de paternidad | Sí (EPS) | **Sí** | **Sí** | GH |
| LR | Licencia remunerada | Sí | Sí | **Sí** (`licencias`) | Jefe / Admin |
| LNR | Licencia no remunerada | No | Sí | **Sí** (`licencias`) | Jefe / Admin |
| LUT | Licencia de luto | Sí (5 días hábiles) | Sí | **Sí** | Jefe / Admin |
| CAL | Calamidad doméstica | Sí | Sí | **Sí** | Jefe / Admin |
| VAC | Vacaciones disfrutadas | Sí | No | **Sí** (`vacaciones`) | Solicitud → GH aprueba |
| SUS | Suspensión disciplinaria | No | Sí | **Sí** (`descargos`) | GH |
| ING | Ingreso (primer día) | — | Sí (docs) | **Sí** (`contratacion`) | Admin solicita → GH |
| REN | Renuncia | — | **Sí** (carta) | **Sí** (`retiros`) | Admin / Jefe |
| TER | Terminación de contrato (con/sin justa causa, fin de término) | — | **Sí** | **Sí** (`retiros`) | GH |
| TRA | Traslado de sede | — | No | Sí | GH |

La lista vive en base de datos (`PayrollNoveltyType`), así se pueden crear códigos nuevos sin desplegar código.

### 5.5 Novedades de rango vs. celdas

Hay dos tipos de dato:

- **Celda diaria** (`PayrollDayEntry`): el horario o código de un empleado en un día.
- **Novedad de rango** (`PayrollNovelty`): incapacidades, vacaciones, licencias, retiros. Tienen fecha inicio/fin, soporte, estado y tarea de GH. Al crearla, **pinta automáticamente** las celdas de esos días. Puede cruzar cortes (una incapacidad del 12 al 20 afecta las dos quincenas) y la app lo parte sola.

---

## 6. Submódulo D · Panel de Gestión Humana (tareas)

### 6.1 Bandeja

```
Gestión Humana · Tareas                         [Mis tareas] [Todas] [Sin asignar]
Filtros: sede · tipo · estado · corte · vence
┌──────┬────────────┬─────────────┬──────────────────┬───────────┬────────────┬─────────┐
│ Tipo │ Empleado   │ Sede        │ Detalle          │ Asignada a│ Estado     │ Vence   │
├──────┼────────────┼─────────────┼──────────────────┼───────────┼────────────┼─────────┤
│ INC  │ Pérez Juan │ Norte       │ 4–8 nov · 5 días │ Laura M.  │ Radicada   │ 13 nov ⚠│
│ REN  │ Ruiz Luis  │ Norte       │ Retiro 15 nov    │ Carlos P. │ En trámite │ 15 nov  │
│ ING  │ (nuevo)    │ Sur         │ Mesero desde 3/11│ —         │ Sin asignar│ 2 nov ✖ │
└──────┴────────────┴─────────────┴──────────────────┴───────────┴────────────┴─────────┘
```

- Vista **lista** y vista **tablero Kanban** por estado.
- Contadores: tareas que **bloquean el corte actual**, vencidas, sin asignar.
- Notificación push al asignado; recordatorio cuando se acerca el vencimiento.

### 6.2 Estados genéricos de tarea

```
Sin asignar → Asignada → En trámite → (Requiere información ↔ En trámite) → Aprobada para nómina
                                                                          ↘ Rechazada (vuelve a la sede con motivo)
```

- **"Requiere información"** devuelve la tarea al administrador/jefe que la creó (ej. falta la foto de la incapacidad), con notificación.
- **"Aprobada para nómina"** es lo único que la liquidación tiene en cuenta. Una novedad no aprobada **bloquea** la verificación del corte (o, por decisión de GH, se puede "diferir al siguiente corte" con motivo).

### 6.3 Flujos específicos

#### Incapacidades (ejemplo completo)

1. Jefe/Admin marca INC en la planilla, sube la foto de la incapacidad y escribe el diagnóstico/número si lo tiene.
2. Se crea la tarea y se asigna a la persona con función `incapacidades`.
3. La analista **valida** (fechas, entidad, prórroga o inicial, días), puede corregir fechas.
4. **Radica** ante la EPS o ARL: registra número de radicado, fecha y adjunta el comprobante.
5. **Aprueba para nómina** → la liquidación aplica las reglas de pago (días 1–2 empleador, 3+ EPS, ARL 100%…).
6. **Recobro (cartera)**: la tarea sigue viva en una sub-bandeja "Recobros" con estados *Radicada → Aprobada por entidad → Pagada por entidad / Rechazada por entidad*, valor esperado vs. valor recibido y fecha de pago. Esto da un **reporte de cartera de incapacidades por entidad**, que normalmente se pierde en Excel.

> El paso 5 no espera al 6: la empresa paga al empleado en la nómina y luego recupera la plata de la EPS.

#### Vacaciones

1. Admin o GH crea la solicitud (fechas). La app calcula **días hábiles** (sin domingos ni festivos) y muestra el **saldo** del empleado (15 días hábiles por año trabajado, acumulados desde la fecha de ingreso).
2. Función `vacaciones` aprueba o rechaza.
3. Al aprobar, se pintan las celdas VAC y se liquida el valor de vacaciones (sobre el salario base del empleado).

#### Ingresos (nuevo empleado)

1. Admin de sede solicita: nombre, cédula, cargo, área, fecha de inicio, salario propuesto.
2. Función `contratacion`: completa datos, sube documentos (hoja de vida, cédula, certificados), registra **afiliaciones** (EPS, AFP, ARL con nivel de riesgo, caja de compensación) y firma de contrato.
3. Al aprobar, el empleado queda **activo** en la sede desde la fecha de ingreso y aparece en la planilla. Se crea el `Employee` (o se reactiva si ya existía).

#### Renuncias y terminaciones

1. Admin/Jefe registra la renuncia con la carta, o GH registra la terminación (tipo: renuncia, mutuo acuerdo, justa causa, sin justa causa, fin de término fijo, periodo de prueba).
2. Función `retiros`: paz y salvo (dotación, préstamos, bajas pendientes), examen de egreso, desafiliaciones.
3. Al aprobar, el empleado queda inactivo desde el día siguiente al último día laborado, y la liquidación del corte incluye la **liquidación final de prestaciones** (cesantías, intereses, prima, vacaciones pendientes y, si aplica, indemnización).

#### Faltas y descargos

- La falta injustificada genera tarea de `descargos`. GH decide: descontar el día (y el dominical proporcional, según la ley), o justificarla (se convierte en otra novedad).

---

## 7. Submódulo E · Descuentos automáticos (descuadres y bajas)

### 7.1 Descuadres de caja

- **Fuente**: cuadres en estado `Revisado y confirmado por tesorería` cuya fecha cae dentro del corte.
- **Valor**: `cashierChargeCents()` de `report.math.ts` (ya incluye el tope de descuento que Tesorería define y las transferencias no encontradas).
- **Empleado**: `User.employeeId` del cajero (brecha §1.6.1).
- **Momento**: se recalculan al preliquidar y se **congelan** al liquidar. Un cuadre que Tesorería confirme después del cierre entra al **siguiente** corte (por fecha de confirmación, no por fecha del cuadre, para que nunca se pierda ni se duplique).
- Cada descuento queda enlazado al cuadre (`sourceType = 'cash'`, `sourceId`) para poder auditarlo desde el desprendible.

### 7.2 Bajas

- **Fuente**: bajas con `payrollStatus = 'Autorizada para exportar'`.
- **Valor por empleado**: `allocations[].cents` (ya existe).
- Al liquidar, la baja pasa a `payrollStatus = 'Descontada en nómina'` con referencia al corte. Así no se descuenta dos veces.

### 7.3 Protecciones

- **Tope de descuento por corte** configurable (ej. que el neto no baje del 50% del devengado, o del límite que defina el abogado laboral). Si se pasa, el excedente se **difiere** al siguiente corte como saldo pendiente.
- Descuentos requieren autorización escrita del trabajador (Art. 149 CST). Se recomienda guardar en el empleado una **autorización general de descuentos firmada** como soporte.
- El cajero/empleado ve en su desprendible el detalle (fecha del cuadre / baja).

### 7.4 Otros descuentos y devengados manuales

Nómina puede agregar **conceptos manuales** por corte: préstamos/libranzas (cuotas), anticipos, embargos, bonificaciones, comisiones, propinas (si se manejan por nómina), auxilio de alimentación, etc. Préstamos se modelan con saldo y cuotas para que se descuenten solos cada corte.

---

## 8. Submódulo F · Liquidación

### 8.1 Pasos

1. **Preliquidar**: el motor calcula todo, sin guardar como definitivo. Nómina ve una tabla por empleado con devengados, deducciones y neto, más **alertas** (empleado sin cuenta bancaria, sin correo, neto negativo, salario por debajo del mínimo, días > 15…).
2. **Ajustar**: Nómina puede agregar conceptos manuales o devolver una sede/tarea a GH.
3. **Liquidar**: se congela el resultado (`PayrollRun` + `PayrollRunLine` por empleado y concepto). Desde aquí todo se puede regenerar idéntico (archivos, desprendibles, DIAN).

### 8.2 Conceptos que calcula el motor

**Devengados**

- Salario básico (días laborados × salario diario; salario mensual / 30).
- Auxilio de transporte (si devenga hasta 2 SMMLV; proporcional a días laborados; no se paga en vacaciones ni incapacidad).
- Horas extra: diurna, nocturna, dominical/festiva diurna y nocturna.
- Recargo nocturno, recargo dominical/festivo.
- Incapacidades (según tipo y día de la incapacidad).
- Licencias remuneradas, vacaciones disfrutadas.
- Bonificaciones y otros manuales.
- En la liquidación final (retiro): cesantías, intereses, prima, vacaciones compensadas, indemnización.

**Deducciones**

- Salud empleado 4% y pensión 4% (sobre IBC).
- Fondo de solidaridad pensional (si devenga ≥ 4 SMMLV).
- Retención en la fuente (si aplica; normalmente no en la mayoría del personal operativo, pero el campo debe existir).
- Descuadres de caja, bajas, préstamos, anticipos, embargos, otros.

**Provisiones / costo empresa** (para reportes de gerencia, no para el desprendible)

- Salud, pensión y ARL empleador, caja, ICBF/SENA (si aplica), cesantías, intereses, prima, vacaciones.

### 8.3 Parámetros legales — configurables, no "quemados" en el código

> Los valores siguientes deben **confirmarse con el contador antes de producción**. Cambian cada año y algunos están en transición por la reforma laboral (Ley 2466 de 2025). Por eso van en una tabla `PayrollParameter` con **vigencia desde/hasta**, y el motor toma el valor vigente en la fecha de cada día trabajado.

| Parámetro | Notas |
|---|---|
| SMMLV y auxilio de transporte | Se actualizan cada enero. |
| Jornada máxima semanal | Ley 2101 de 2021: reducción gradual (42 h desde julio de 2026). Afecta el valor de la hora y cuándo empieza la hora extra. |
| Inicio de la jornada nocturna | Con la reforma laboral el trabajo nocturno pasa a contarse desde las 7:00 p. m. Verificar fecha de entrada en vigencia aplicable. |
| Recargo dominical/festivo | En incremento gradual por la reforma (75 % → 80 % → 90 % → 100 % por años, cada julio). |
| Recargo nocturno | 35 %. |
| Hora extra diurna / nocturna | 25 % / 75 %. |
| Incapacidad EG | Días 1–2 a cargo del empleador; desde el día 3 EPS; 66,67 % del IBC, nunca menos de 1 SMMLV diario proporcional; reglas distintas después del día 90 y 180. |
| Incapacidad laboral (ARL) | 100 %. |
| Festivos de Colombia | Tabla por año (incluye Ley Emiliani). |

Recomendación: el motor de cálculo va en un archivo **puro** (`payroll.math.ts`), sin base de datos, igual que `report.math.ts` y `day-report.math.ts`, con **muchas pruebas unitarias** de casos reales (mesero con dominical nocturno, incapacidad que cruza quincenas, retiro a mitad de corte, etc.).

---

## 9. Submódulo G · Salidas

### 9.1 Archivo plano para Siigo (fase actual)

- Siigo Nube importa **novedades de nómina** desde una **plantilla Excel/CSV** propia. Antes de programar hay que **descargar la plantilla oficial desde la cuenta de Siigo** de la empresa (cambia según la versión del producto) y mapear:
  - Identificación del empleado → `Employee.document`
  - Contrato → `Employee.siigoContract` (ya existe el campo)
  - Concepto → **código del concepto en Siigo** (tabla de mapeo `PayrollConcept.siigoCode`, configurable)
  - Cantidad (días u horas) y/o valor
  - Fechas de la novedad (incapacidades, vacaciones, licencias)
- Hay dos estrategias, a decidir con el contador:
  1. **Exportar novedades** (días, horas, incapacidades, descuentos) y dejar que **Siigo liquide**. Más simple, Siigo sigue siendo la fuente de verdad. ← **Recomendado para empezar.**
  2. **Exportar la nómina ya liquidada** desde la app. Requiere que el motor propio sea exacto; es el paso previo a la DIAN directa.
- Generar `.xlsx` (Siigo suele pedir Excel) además de `.csv`. Se puede usar `exceljs` en el backend.
- Guardar cada archivo generado (como ya se hace con `SavedReport`) con quién lo generó y un hash, para saber exactamente qué se subió.

### 9.2 Archivos planos para bancos (dispersión)

- Cada banco tiene su formato (Bancolombia PAB/SAP, Davivienda, BBVA, Banco de Bogotá, Nequi/Daviplata para quien no tenga cuenta…). Se diseña un **generador por plantilla**: una definición por banco con columnas, ancho fijo o separador, relleno, encabezado/totales.
- Datos necesarios del empleado: banco, tipo de cuenta (ahorros/corriente/billetera), número de cuenta, tipo y número de documento.
- Datos de la empresa: NIT, cuenta origen, número de lote/secuencia.
- La app agrupa por banco y genera un archivo por banco. Validaciones: cuenta vacía, documento inválido, total ≠ suma del neto.
- Al marcar el corte como **Pagado**, se guarda la fecha y la referencia del lote.

### 9.3 Desprendibles de pago por correo

- PDF por empleado con `pdfkit` (mismo estilo de marca que los reportes actuales): datos del empleado, periodo, días, devengados, deducciones con detalle (ej. "Descuadre caja 12/11 Noche: $15.000"), neto, cuenta de pago.
- **Proteger el PDF con contraseña** (ej. número de cédula) — es información sensible.
- **Proveedor de correo**: no existe hoy. Opciones: Amazon SES, Resend, Brevo, o SMTP de Google Workspace. Recomendado un proveedor transaccional (SES o Resend) con dominio `nova.example.com` verificado (SPF, DKIM, DMARC) para que no lleguen a spam.
- **Cola de envío** (tabla `PayslipDelivery` con estado: Pendiente, Enviado, Rebotado, Error) y reintentos; reenvío individual desde la app.
- Opcional a futuro: que el empleado consulte sus desprendibles en la misma PWA (rol `empleado`, solo ve lo suyo).

### 9.4 Nómina electrónica DIAN (fase futura)

Lo que exige (Resolución DIAN 000013 de 2021 y modificatorias):

- **Documento soporte de pago de nómina electrónica** en XML (estándar UBL de la DIAN), **firmado digitalmente**, con código único **CUNE**, por cada empleado, **mensual**, transmitido dentro de los primeros días hábiles del mes siguiente.
- **Notas de ajuste** (reemplazo o eliminación) cuando algo cambia después de transmitir.
- Habilitación ante la DIAN como **software propio**, o uso de un **proveedor tecnológico** autorizado.

Recomendación por etapas:

1. **Mientras se usa Siigo**: Siigo transmite a la DIAN. La app no transmite.
2. **Paso intermedio**: la app envía la nómina liquidada a un **proveedor tecnológico con API** (varios proveedores colombianos la ofrecen); ellos firman y transmiten. Se necesita certificado de firma y contrato con el proveedor, pero no habilitarse como software propio.
3. **Software propio** (solo si el volumen lo justifica): generación de XML, firma XAdES, set de pruebas de habilitación, manejo de respuestas/rechazos. Es el camino más costoso y con más carga de mantenimiento.

El modelo de datos se diseña desde la fase 1 con la estructura que pide la DIAN (conceptos clasificados igual que el anexo técnico, periodo mensual, tipo de documento, consecutivo), para que llegar a la etapa 2 sea agregar un "conector", no rehacer el módulo.

---

## 10. Modelo de datos propuesto (Prisma)

> Borrador; siguiendo las convenciones actuales (ids `String`, fechas `String`, dinero `BigInt` en centavos, `@@map` en snake_case).

```prisma
// --- Cambios a modelos existentes ---------------------------------------
model User {
  // ...
  employeeId String?  @map("employee_id")   // vincula cajero ↔ empleado (descuadres)
  areas      Json     @default("[]")         // jefe: ["Cocina"], ["Servicio"]
  hrFunctions Json    @default("[]")         // ["incapacidades", "retiros"]
}

model Employee {
  // existentes: id, name, branch, job, zone, document, siigoContract, active
  documentType     String  @default("CC")  @map("document_type")
  firstName        String  @default("")    @map("first_name")
  lastName         String  @default("")    @map("last_name")
  email            String  @default("")
  phone            String  @default("")
  hireDate         String? @map("hire_date")
  endDate          String? @map("end_date")
  contractType     String  @default("Indefinido") @map("contract_type") // Fijo, Obra labor, Aprendiz…
  salaryCents      BigInt  @default(0) @map("salary_cents")
  salaryType       String  @default("Ordinario") @map("salary_type")   // Ordinario, Integral
  transportAid     Boolean @default(true) @map("transport_aid")
  eps              String  @default("")
  afp              String  @default("")
  arlRiskLevel     Int     @default(1) @map("arl_risk_level")
  ccf              String  @default("")                       // caja de compensación
  bank             String  @default("")
  accountType      String  @default("") @map("account_type")
  accountNumberEnc String  @default("") @map("account_number_enc") // cifrado
  defaultShift     String? @map("default_shift")
}

// --- Configuración ------------------------------------------------------
model PayrollCalendar   { id, name, frequency /* quincenal|mensual */, cutDays Json, active }
model PayrollShift      { id, branch?, code, name, segments Json /* [{start,end}] */, breakMinutes, active }
model PayrollNoveltyType{ id, code, name, color, paid Boolean, needsEvidence Boolean,
                          hrFunction String? /* incapacidades… */, kind /* dia|rango|evento */,
                          dianConcept String?, siigoCode String?, active }
model PayrollParameter  { id, key, value String, validFrom String, validTo String? }
model Holiday           { date String @id, name }
model PayrollConcept    { id, code, name, kind /* devengado|deduccion|provision */,
                          siigoCode String?, dianCode String?, active }

// --- Corte y planilla ---------------------------------------------------
model PayrollPeriod {
  id, calendarId, label /* "Nov 2026 · Q1" */, startDate, endDate, payDate,
  status /* Programado, Abierto, En verificación GH, Verificado, Preliquidado, Liquidado, Pagado, Transmitido DIAN */,
  verifiedBy?, verifiedAt?, liquidatedBy?, liquidatedAt?, version Int
  @@unique([calendarId, startDate])
}
model PayrollPeriodBranch {
  periodId, branch, status /* Abierta, Áreas enviadas, Cerrada, Devuelta */,
  areaStatus Json /* {"Cocina":"Enviada","Servicio":"Abierta"} */,
  closedBy?, closedAt?, returnReason?
  @@id([periodId, branch])
}
model PayrollDayEntry {        // una celda de la planilla
  id, periodId, branch, employeeId, date,
  code /* T1, D, INC… */, shiftId?, segments Json? /* horas reales si difieren */,
  extraMinutes Json? /* {diurna:120, nocturna:0} */, noveltyId?, notes?,
  status /* Programado, Registrado */, version Int, updatedBy, updatedAt
  @@unique([employeeId, date])
  @@index([periodId, branch])
}
model PayrollNovelty {         // novedades de rango / eventos
  id, employeeId, branch, typeId, startDate, endDate, days Decimal?,
  details Json /* entidad, radicado, diagnóstico, tipo de retiro… */,
  evidence Json, status /* Pendiente GH, Aprobada para nómina, Rechazada, Diferida */,
  createdBy, createdAt, approvedBy?, approvedAt?, appliedPeriodId?
}

// --- Gestión Humana -----------------------------------------------------
model HrTask {
  id, noveltyId?, employeeId?, branch, periodId?, function /* incapacidades… */,
  title, status /* Sin asignar, Asignada, En trámite, Requiere información, Aprobada para nómina, Rechazada */,
  assigneeId?, createdBy, createdAt, dueAt?, blocksPeriod Boolean, resolvedAt?
}
model HrTaskEvent { id, taskId, actorId, at, action, comment?, evidence Json? }
model DisabilityClaim {        // recobro de incapacidades
  id, noveltyId, entity /* EPS/ARL */, filedNumber?, filedAt?,
  expectedCents BigInt, receivedCents BigInt?, status /* Por radicar, Radicada, Aprobada, Pagada, Rechazada */,
  paidAt?, notes?
}

// --- Descuentos y préstamos --------------------------------------------
model PayrollAdjustment {      // descuadres, bajas, manuales
  id, employeeId, periodId?, conceptId, amountCents BigInt,
  sourceType /* cash, loss, manual, loan */, sourceId?, description,
  status /* Pendiente, Aplicado, Diferido, Anulado */, createdBy, createdAt
  @@unique([sourceType, sourceId, employeeId])   // evita duplicar un descuadre/baja
}
model EmployeeLoan { id, employeeId, totalCents, installmentCents, balanceCents, startPeriodId, status }

// --- Liquidación y salidas ---------------------------------------------
model PayrollRun     { id, periodId, status, totals Json, createdBy, createdAt, frozenAt? }
model PayrollRunLine { id, runId, employeeId, conceptId, quantity Decimal?, amountCents BigInt, detail Json? }
model PayrollExport  { id, runId, kind /* siigo, banco:<id>, dian */, fileName, sha256, byteSize, createdBy, createdAt }
model PayslipDelivery{ id, runId, employeeId, email, status, attempts Int, lastError?, sentAt? }
```

---

## 11. API propuesta (`/api/nomina/...`)

| Método | Ruta | Quién |
|---|---|---|
| GET | `/nomina/periodos?status=` | todos los de nómina |
| GET | `/nomina/periodos/:id/sedes/:branch/planilla?area=` | admin, jefe, GH, nómina |
| PATCH | `/nomina/planilla/celdas` (lote de celdas con `version`) | admin, jefe (su área) |
| POST | `/nomina/periodos/:id/sedes/:branch/areas/:area/enviar` | jefe, admin |
| POST | `/nomina/periodos/:id/sedes/:branch/cerrar` | admin |
| POST | `/nomina/periodos/:id/sedes/:branch/devolver` | GH |
| POST/PATCH | `/nomina/novedades` | admin, jefe, GH |
| GET | `/gh/tareas?mias=1&estado=&funcion=` | GH, analista |
| POST | `/gh/tareas/:id/asignar` · `/estado` · `/comentar` | GH, analista |
| GET/PATCH | `/gh/recobros` | analista (incapacidades) |
| GET/POST/PATCH | `/gh/empleados` | GH |
| POST | `/nomina/periodos/:id/verificar` | GH |
| POST | `/nomina/periodos/:id/preliquidar` | nómina |
| POST | `/nomina/periodos/:id/liquidar` | nómina |
| GET | `/nomina/runs/:id/siigo.xlsx` · `/banco/:banco.txt` | nómina |
| POST | `/nomina/runs/:id/desprendibles/enviar` | nómina |
| POST | `/nomina/periodos/:id/reabrir` | superadmin (con motivo) |
| GET/PUT | `/nomina/config/...` (horarios, novedades, parámetros, festivos, conceptos, bancos) | nómina, superadmin |

Todas con Zod en `validation-schemas.ts` (o un `nomina.schemas.ts` propio) y `writeAudit` en cada escritura.

---

## 12. Estructura de carpetas propuesta

```
backend/src/modules/nomina/
  nomina.routes.ts          ← router propio, montado en routes.ts
  nomina.schemas.ts
  period.service.ts         ← apertura automática, estados, cierres
  grid.service.ts           ← lectura/escritura de la planilla
  novelty.service.ts
  adjustments.service.ts    ← descuadres + bajas → descuentos
  payroll.math.ts           ← motor puro de cálculo (con pruebas)
  hours.math.ts             ← horas diurnas/nocturnas/extra/recargos desde horarios
  liquidation.service.ts
  exports/siigo.ts
  exports/bank/            ← una plantilla por banco
  payslip-pdf.ts
  mailer.ts
  dian/                     ← fase 6
backend/src/modules/gh/
  task.service.ts
  employee.service.ts
  disability-claims.service.ts

frontend/src/features/nomina/
  PayrollPeriodsPage.tsx
  grid/PayrollGridPage.tsx  ← la "hoja de Excel"
  grid/GridCell.tsx, CellEditorPanel.tsx, MobileDayView.tsx
  liquidacion/LiquidationPage.tsx
  config/                   ← horarios, novedades, parámetros
frontend/src/features/gestion-humana/
  TaskBoardPage.tsx, TaskDetailPage.tsx, ClaimsPage.tsx, EmployeesPage.tsx
```

Tareas programadas (abrir corte, recordatorios de cierre, reintentos de correo): un `setInterval`/cron dentro de la API es suficiente al inicio (un solo contenedor); usar `pg_advisory_lock` para que no corra dos veces si un día hay dos réplicas.

---

## 13. Plan por fase

| Fase | Entrega | Depende de | Esfuerzo aprox.* |
|---|---|---|---|
| **0. Base** | Roles `gestion_humana`, `analista_gh`, `nomina`; `User.areas`, `User.employeeId`, `User.hrFunctions`; ampliar `Employee`; pantalla de empleados para GH; importar empleados desde Excel/Siigo | — | 1–2 semanas |
| **1. Planilla** | Calendario de cortes, apertura automática, catálogo de horarios y novedades, cuadrícula tipo Excel (escritorio + móvil), envío por área, cierre por sede | 0 | 3–4 semanas |
| **2. Gestión Humana** | Novedades de rango, tareas, asignación por función, estados, soportes, recobro de incapacidades, ingresos/retiros, vacaciones con saldo, verificación del corte | 1 | 3 semanas |
| **3. Descuentos automáticos** | Descuadres y bajas al corte, préstamos, conceptos manuales, topes | 0, 1 | 1–2 semanas |
| **4. Exportación Siigo** | Mapeo de conceptos, exportar **novedades** al formato Siigo, historial de archivos. **Aquí ya se puede operar en producción** | 1–3 | 1–2 semanas |
| **5. Liquidación + banco + desprendibles** | Motor de cálculo con pruebas, preliquidación, liquidación, archivos de banco, PDF de desprendibles, envío por correo | 4 | 4–5 semanas |
| **6. DIAN** | Conector con proveedor tecnológico (o software propio), documento mensual, notas de ajuste | 5 | 3–6 semanas |

 Estimaciones orientativas para una persona; dependen de cuántas reglas legales se automaticen en la fase 5.

**Sugerencia de arranque**: hacer la fase 0 + 1 y ponerla a prueba en **una sola sede** durante un corte completo, en paralelo con el Excel actual. Comparar al final del corte. Luego ir sumando sedes.

---

## 14. Riesgos y decisiones pendientes

| Tema | Pregunta para decidir |
|---|---|
| Frecuencia | ¿Todas las sedes cortan igual (1–15 / 16–30)? ¿Hay personal pagado distinto (por días, medio tiempo, aprendices SENA)? |
| Quién liquida | ¿Siigo sigue liquidando (exportar solo novedades) o la app liquida? (Recomendado: Siigo primero.) |
| Horarios | ¿Los turnos son fijos por sede o cambian mucho? ¿Hay marcación (reloj biométrico) que podamos importar en vez de digitar? |
| Salarios | ¿Los administradores de sede pueden ver salarios? (Propuesta: no.) |
| Descuentos | ¿Tope máximo de descuento por corte? ¿Existe autorización firmada de descuentos por empleado? |
| Propinas | ¿Pasan por nómina? Si sí, son un concepto y un flujo aparte. |
| Correo | ¿Qué proveedor y qué remitente (`nomina@nova.example.com`)? |
| Bancos | ¿Qué bancos usa la empresa para dispersar? Necesitamos el instructivo de formato de cada uno. |
| Siigo | Descargar la plantilla oficial de importación de novedades y la lista de códigos de concepto de la cuenta de Siigo. |
| Seguridad | Cifrado de cuentas bancarias, quién descarga archivos de banco, doble aprobación antes de enviar el archivo al banco. |
| Legal | Validar con contador/abogado laboral los parámetros de la reforma laboral (Ley 2466 de 2025) y la jornada (Ley 2101 de 2021) vigentes al momento de salir a producción. |

---

## 15. Ideas adicionales (valor extra)

1. **Programación de turnos (planeación)**: que el jefe arme el cuadro de turnos de la semana siguiente en la misma cuadrícula; el día real solo confirma o corrige. Reduce la digitación a casi cero.
2. **Integración con reloj biométrico / marcación desde la PWA** (con geolocalización de la sede): las horas reales llegan solas y el jefe solo aprueba excepciones.
3. **Portal del empleado** en la misma PWA: ver desprendibles, saldo de vacaciones, solicitar vacaciones/permisos, subir incapacidad con la cámara (ya existe `CameraCapture`).
4. **Alertas inteligentes**: empleado con más de 6 días seguidos sin descanso, horas extra por encima del límite legal, vencimiento de contratos a término fijo (preaviso de 30 días), periodo de prueba que vence, incapacidades que superan 90/180 días.
5. **Tablero de gerencia**: costo de nómina por sede y por área, horas extra por sede, ausentismo, rotación (ingresos vs. retiros), cartera de incapacidades por EPS.
6. **Certificados laborales** generados en PDF desde el maestro de empleados.
7. **Dotación y paz y salvo**: registro de entrega de uniformes y verificación al retiro.
8. **Seguridad social (PILA)**: a futuro, generar el archivo plano de la planilla PILA desde la misma liquidación (hoy lo hace Siigo o el operador).
9. **Simulador**: "¿cuánto cuesta este turno extra el domingo?" para que el administrador vea el impacto antes de programar.

---

## 16. Próximos pasos concretos

1. Revisar este documento y responder las preguntas de §14.
2. Conseguir: plantilla de importación de novedades de Siigo, códigos de conceptos de Siigo, formatos de los bancos, lista real de horarios por sede.
3. Arrancar fase 0 en `develop`: migración de Prisma (roles, `User.employeeId`, `User.areas`, campos nuevos de `Employee`) + pantalla de empleados para GH.
4. Fase 1 piloto en una sede.
