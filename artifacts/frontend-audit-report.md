# Auditoría de Frontend — Carbones · Operación

**Fecha:** 24 de septiembre de 2026  
**Versión analizada:** 1.2.0  
**Auditor:** Agente de IA (Senior Frontend Engineer + QA Lead)

---

## Resumen Ejecutivo

La aplicación **Carbones · Operación** es una PWA React moderna y bien estructurada para la gestión de cuadres de caja, bajas de inventario, gastos y reportes de tesorería del restaurante Carbones y Parrilla. El código demuestra un nivel de madurez considerable con buenas prácticas de desarrollo, aunque existen áreas de mejora relacionadas con accesibilidad, seguridad y mantenibilidad.

### Estado General: **7.4/10** — Bueno con oportunidades de mejora

| Área | Puntuación | Estado |
|------|------------|--------|
| Sintaxis/Tipos | 9/10 | ✅ Excelente |
| Arquitectura | 8/10 | ✅ Muy buena |
| Componentes | 7/10 | ⚠️ Buena, algunos god components |
| Comportamiento/UX | 7/10 | ⚠️ Buena, algunos riesgos |
| Seguridad | 7/10 | ⚠️ Adecuada, mejoras recomendadas |
| Accesibilidad | 6/10 | ⚠️ Básica, necesita trabajo |
| Performance | 8/10 | ✅ Muy buena |
| Tests | 7/10 | ⚠️ Cobertura parcial |
| Mantenibilidad | 7/10 | ⚠️ Buena, código limpio |

---

## Stack Tecnológico y Estructura

### Dependencias Principales

```json
{
  "react": "^19.1.1",
  "react-dom": "^19.1.1",
  "react-router-dom": "^7.8.2",
  "@tanstack/react-query": "^5.90.2",
  "react-hook-form": "^7.62.0",
  "firebase": "^11.8.1",
  "idb-keyval": "^6.3.0"
}
```

### Herramientas de Desarrollo

- **Build:** Vite 7.1.4
- **Tipos:** TypeScript 5.9.2
- **Tests:** Vitest 4.1.11
- **PWA:** vite-plugin-pwa 1.3.0

### Estructura de Directorios

```
frontend/src/
├── app/              # Router y QueryClient
├── components/       # 34 componentes reutilizables
├── config/           # Constantes, Firebase, versión
├── context/          # AuthContext, ToastContext
├── features/         # Módulos de dominio
│   ├── bajas/        # Gestión de pérdidas/bajas
│   ├── cuadres/      # Cuadres de caja (principal)
│   ├── gastos/       # Gestión de gastos
│   ├── notificaciones/
│   ├── productos/
│   ├── tesoreria/
│   └── usuarios/
├── hooks/            # 4 hooks personalizados
├── layouts/          # AppLayout, AuthLayout
├── pages/            # Dashboard, Login, NotFound
├── pwa/              # Service Worker, cache, registro
├── services/         # 10 servicios API
├── theme/            # Sistema de temas
├── types/            # Tipos TypeScript
└── utils/            # 15 módulos de utilidades
```

**Total de archivos:** 140 archivos TypeScript/TSX

---

## Mapa de Rutas y Control de Acceso

### Rutas Públicas

| Ruta | Componente | Descripción |
|------|------------|-------------|
| `/login` | `LoginPage` | Autenticación |
| `/` | Redirect → `/app` | — |
| `*` | `NotFoundPage` | 404 |

### Rutas Protegidas (requieren sesión)

| Ruta | Componente | Roles Permitidos |
|------|------------|------------------|
| `/app` | `DashboardPage` | Todos |
| `/app/cuadres` | `CashListPage` | cajero, administrador, tesoreria, gerencia, superadmin |
| `/app/cuadres/nuevo` | `CashCreatePage` | cajero, administrador |
| `/app/cuadres/:id` | `CashDetailPage` | cajero, administrador, tesoreria, gerencia, superadmin |
| `/app/bajas` | `LowListPage` | administrador, jefe, ingeniera, gerencia, superadmin |
| `/app/bajas/nueva` | `LowCreatePage` | administrador, jefe, ingeniera, gerencia, superadmin |
| `/app/bajas/:id` | `LowDetailPage` | administrador, jefe, ingeniera, gerencia, superadmin |
| `/app/gastos` | `ExpenseListPage` | cajero, administrador, tesoreria, gerencia, superadmin |
| `/app/gastos/nuevo` | `ExpenseCreatePage` | cajero, administrador, tesoreria, gerencia, superadmin |
| `/app/cierre-dia` | `DayListPage` | Todos |
| `/app/admin` | `AdminPage` | superadmin |
| `/app/productos` | `ProductsPage` | ingeniera |
| `/app/notificaciones` | `NotificationsPage` | Todos |

### Sistema de Roles

```typescript
type Role = 'cajero' | 'administrador' | 'jefe' | 'tesoreria' | 'ingeniera' | 'gerencia' | 'superadmin';
```

---

## Resultados de Verificaciones Automáticas

### TypeCheck ✅ PASS

```bash
$ npm run typecheck
> tsc -p tsconfig.app.json --noEmit
# Sin errores
```

### Tests ✅ PASS

```bash
$ npm test
 RUN  v4.1.11 /workspace/frontend

 Test Files  16 passed (16)
      Tests  59 passed (59)
   Duration  1.50s
```

**Archivos de test:**
- `utils/shifts.test.ts`
- `utils/cashStatus.test.ts`
- `utils/cashDraftStorage.test.ts`
- `utils/perspectiveCrop.test.ts`
- `utils/permissions.test.ts`
- `utils/dayCompare.test.ts`
- `utils/dates.test.ts`
- `utils/money.test.ts`
- `utils/history.test.ts`
- `utils/transferReview.test.ts`
- `utils/correctionFields.test.ts`
- `utils/cropRect.test.ts`
- `services/sessionActivity.test.ts`
- `services/authService.test.ts`
- `components/PhotoCropper.test.ts`
- `components/FilterBar.test.ts`

### Build ✅ PASS

```bash
$ npm run build
vite v7.3.6 building client environment for production...
✓ 221 modules transformed.
✓ built in 2.37s

PWA v1.3.0
mode      generateSW
precache  69 entries (1246.95 KiB)
```

**Chunks principales:**
| Archivo | Tamaño | Gzip |
|---------|--------|------|
| `index-B4oPEoJY.js` | 294 KB | 94 KB |
| `firebase-B-y6M0XY.js` | 131 KB | 40 KB |
| `CashDetailPage-BvVEovyV.js` | 50 KB | 13 KB |
| `query-T51cAv6Q.js` | 46 KB | 14 KB |
| `index-CsVR4OGc.css` | 57 KB | 11 KB |

---

## Hallazgos por Severidad

### 🔴 CRÍTICO (0 hallazgos)

No se encontraron vulnerabilidades críticas de seguridad ni errores que impidan el funcionamiento de la aplicación.

---

### 🟠 ALTO (3 hallazgos)

#### A1. Verificación de Permisos Solo en Cliente

**Archivo:** `src/components/RoleGuard.tsx`, `src/components/Sidebar.tsx`

**Evidencia:**
```typescript:15:20:src/components/RoleGuard.tsx
export function RoleGuard({ roles, children, fallback = 'message' }: RoleGuardProps) {
  const { role } = useAuth();
  if (can(role ?? undefined, ...roles)) return children;
  if (fallback === 'hide') return null;
  if (fallback === 'redirect') return <Navigate to="/app" replace />;
  return <ErrorState title="Sin acceso" message="Tu rol no tiene permiso para esta pantalla. La autorización real la confirma el servidor." />;
}
```

**Impacto:** Un usuario malicioso podría manipular el estado local o los tokens para ver interfaces de roles superiores. Aunque el mensaje menciona que "la autorización real la confirma el servidor", la verificación del servidor no es visible en el código frontend.

**Recomendación:** 
1. Asegurar que TODAS las operaciones sensibles verifiquen permisos en el backend (parece que ya lo hacen según el texto del mensaje de error)
2. Considerar no renderizar datos sensibles hasta confirmar la autorización del servidor
3. Documentar qué endpoints verifican qué permisos

---

#### A2. Token Demo Almacenado en sessionStorage sin Protección

**Archivo:** `src/services/authService.ts:9`, `src/config/constants.ts:3`

**Evidencia:**
```typescript
export const DEMO_TOKEN_KEY = 'operation-token';
// ...
sessionStorage.setItem(DEMO_TOKEN_KEY, result.token);
```

**Impacto:** En modo demo, el token se almacena en `sessionStorage` sin ninguna protección adicional. Aunque es solo modo demo, establece un patrón que podría ser copiado a producción.

**Recomendación:**
1. Documentar claramente que este patrón es SOLO para demo
2. Considerar usar httpOnly cookies para tokens en producción si no se hace ya
3. Verificar que el token de Firebase se maneje de forma segura (lo hace Firebase internamente)

---

#### A3. Componente CashCreatePage Excesivamente Grande (God Component)

**Archivo:** `src/features/cuadres/creation/CashCreatePage.tsx` (540 líneas)

**Impacto:** 
- Difícil de mantener y testear
- Alta complejidad ciclomática
- 15+ estados locales (`useState`)
- Múltiples efectos secundarios (`useEffect`)
- Mezcla de lógica de UI, validación, navegación y persistencia

**Recomendación:**
1. Extraer hooks personalizados:
   - `useCashDraft()` - manejo de borradores
   - `useCashValidation()` - validación de pasos
   - `useCashSubmission()` - envío del formulario
2. Separar en sub-componentes por paso del wizard
3. Considerar máquina de estados (XState) para el flujo del wizard

---

### 🟡 MEDIO (8 hallazgos)

#### M1. Sin Manejo de Errores en Uploads de Evidencia Concurrentes

**Archivo:** `src/components/EvidenceUploader.tsx:46-57`

**Evidencia:**
```typescript
async function withLimit<T>(task: () => Promise<T>): Promise<T> {
  while (inflight.size >= uploadLimit) {
    await Promise.race(inflight);
  }
  const pending = task();
  inflight.add(pending);
  try {
    return await pending;
  } finally {
    inflight.delete(pending);
  }
}
```

**Impacto:** Si múltiples uploads fallan simultáneamente, el set `inflight` se limpia correctamente pero no hay backoff exponencial ni retry automático para errores de red.

**Recomendación:** Agregar retry con backoff para errores transitorios de red.

---

#### M2. Posible Race Condition en Guardado de Borrador

**Archivo:** `src/features/cuadres/creation/CashCreatePage.tsx:119-172`

**Evidencia:**
```typescript
useEffect(() => {
  // ...
  const gen = ++saveGen.current;
  const timer = window.setTimeout(() => {
    if (discardedRef.current || submittedRef.current || gen !== saveGen.current) return;
    // ...
    void cashClosingService.saveDraft({...})
      .then((row) => {
        draftIdRef.current = row.id;
        if (submittedRef.current) return;
        // ...
      })
  }, 800);
  return () => window.clearTimeout(timer);
}, [/* 15+ dependencies */]);
```

**Impacto:** Con 15+ dependencias en el array, el effect se re-ejecuta frecuentemente. Aunque hay protección con `gen`, el debounce de 800ms puede causar pérdida de datos si el usuario navega muy rápido.

**Recomendación:** 
1. Reducir dependencias usando refs para valores que no necesitan re-render
2. Considerar `useDebouncedCallback` de use-debounce
3. Guardar inmediatamente antes de navegación (beforeunload)

---

#### M3. Cache de Queries Sin Invalidación Selectiva

**Archivo:** `src/app/queryClient.ts` (inferido), múltiples servicios

**Evidencia:**
```typescript
// En múltiples lugares:
await queryClient.invalidateQueries({ queryKey: queryKeys.cash });
await queryClient.invalidateQueries({ queryKey: queryKeys.expenses });
```

**Impacto:** Se invalidan queries completas en lugar de actualizaciones optimistas o selectivas, causando refetches innecesarios.

**Recomendación:** Implementar actualizaciones optimistas donde sea apropiado (TanStack Query `setQueryData`).

---

#### M4. Falta de Estados de Carga en Algunos Componentes

**Archivo:** `src/features/cuadres/CashDetailPage.tsx:86`

**Evidencia:**
```typescript
const expenses = (expensesQuery.data || []).filter(...);
const users = usersQuery.data || [];
// Se usa users sin verificar isLoading
```

**Impacto:** Si `users` no ha cargado, los nombres aparecen como IDs o vacíos temporalmente.

**Recomendación:** Manejar estado de carga para queries dependientes o usar Suspense boundaries.

---

#### M5. Formato de Moneda Inconsistente en Inputs

**Archivo:** `src/utils/money.ts`, `src/components/CurrencyInput.tsx`

**Evidencia:**
```typescript
// money.ts
export function formatCOPGrouped(raw: string): string {
  // Formatea con puntos (1.500.000)
}

// CurrencyInput.tsx
<input
  type="text"
  inputMode="numeric"
  value={formatCOPGrouped(raw)}
  // El usuario puede ingresar valores con comas o puntos
/>
```

**Impacto:** La función `parseCOPInput` maneja múltiples formatos pero puede ser confusa para usuarios (¿150.50 es 150,50 COP o 150.500 COP?).

**Recomendación:** Estandarizar a un solo formato y mostrar ayuda contextual.

---

#### M6. Falta Validación de Tamaño de Respuesta del Servidor

**Archivo:** `src/services/apiClient.ts`

**Evidencia:**
```typescript
export async function apiClient<T>(path: string, init: RequestInit = {}): Promise<T> {
  const response = await apiRaw(path, init);
  return response.json() as Promise<T>;
}
```

**Impacto:** No hay límite en el tamaño de respuesta JSON. Un endpoint malicioso o bug del servidor podría enviar respuestas enormes.

**Recomendación:** Considerar límites de tamaño y streaming para respuestas grandes.

---

#### M7. PWA: Service Worker No Maneja Errores de Red Específicos

**Archivo:** `src/pwa/register.ts:47-48`

**Evidencia:**
```typescript
const check = () => {
  void fetch(`/sw.js?t=${Date.now()}`, { cache: 'no-store' }).catch(() => undefined);
  void registration.update();
};
```

**Impacto:** Los errores de actualización del SW se silencian. El usuario no sabe si la app está desactualizada.

**Recomendación:** Loguear errores y notificar al usuario en caso de fallos repetidos.

---

#### M8. Estados de Formulario No Se Limpian al Navegar

**Archivo:** `src/features/cuadres/corrections/RequestCorrectionModal.tsx`

**Evidencia:**
```typescript
// El estado del modal persiste si se cierra y reabre
const [assigneeType, setAssigneeType] = useState<CorrectionOwner>('cashier');
const [reason, setReason] = useState(CORRECTION_REASONS[0]);
// ...
```

**Impacto:** Si el usuario cierra el modal sin enviar y lo reabre, puede ver datos del intento anterior.

**Recomendación:** Resetear estado en `onClose` o usar una key dinámica en el Modal.

---

### 🟢 BAJO (12 hallazgos)

#### B1. Console.log/Warnings Potenciales en Producción

**Verificación:** No se encontraron `console.log` en el código fuente revisado. ✅

---

#### B2. Componente Modal Sin Focus Trap

**Archivo:** `src/components/Modal.tsx`

**Evidencia:**
```typescript
export function Modal({ title, open, onClose, children }: ModalProps) {
  if (!open) return null;
  return (
    <div className="modal-backdrop" role="presentation" onClick={onClose}>
      <div className="modal" role="dialog" aria-modal="true" aria-labelledby="modal-title" onClick={(event) => event.stopPropagation()}>
        // ...
      </div>
    </div>
  );
}
```

**Impacto:** El foco del teclado puede salir del modal, afectando accesibilidad.

**Recomendación:** Implementar focus trap con `focus-trap-react` o similar.

---

#### B3. Botones Sin Tipo Explícito en Formularios

**Archivo:** Múltiples archivos

**Evidencia:** Se encontraron muchos botones con `type="button"` correctamente, pero algunos podrían beneficiarse de revisión. ✅ Mayormente correcto.

---

#### B4. Falta de `<label>` Asociados en Algunos Inputs

**Archivo:** `src/components/MultiSelect.tsx`, `src/components/SearchSelect.tsx`

**Impacto:** Menor accesibilidad para usuarios de lectores de pantalla.

**Recomendación:** Asegurar que todos los inputs tengan labels asociados con `htmlFor`.

---

#### B5. Imágenes Sin Dimensiones Explícitas

**Archivo:** `src/components/EvidenceUploader.tsx:239`

**Evidencia:**
```typescript
<img src={item.preview} alt="" />
```

**Impacto:** Layout shift durante carga de imágenes.

**Recomendación:** Agregar `width` y `height` o usar aspect-ratio en CSS.

---

#### B6. Textos de Error Genéricos

**Archivo:** `src/services/apiClient.ts:33`

**Evidencia:**
```typescript
return body.error || 'No fue posible completar la solicitud.';
```

**Impacto:** Mensajes poco específicos dificultan debugging del usuario.

**Recomendación:** Incluir más contexto cuando sea seguro (sin exponer datos sensibles).

---

#### B7. Código Duplicado en Servicios

**Archivos:** `src/services/cashClosingService.ts`, `src/services/lowReportService.ts`

**Evidencia:** Patrones similares de `apiClient` repetidos.

**Recomendación:** Considerar un generador de servicios o clase base.

---

#### B8. Magic Numbers en Validaciones

**Archivo:** `src/types/index.ts`

**Evidencia:**
```typescript
export const MAX_EVIDENCE_MB = 8;
export const MAX_TRANSFER_PHOTOS = 30;
export const MAX_CARD_PHOTOS = 4;
```

**Impacto:** Ya están como constantes ✅, pero algunos valores en otros archivos están hardcoded.

---

#### B9. Falta de Documentación de Componentes

**Impacto:** Curva de aprendizaje para nuevos desarrolladores.

**Recomendación:** Agregar JSDoc a componentes principales y props complejas.

---

#### B10. Dependencias con Deprecation Warnings

**Evidencia:** 
```
npm warn deprecated glob@11.1.0: Old versions of glob are not supported
```

**Recomendación:** Actualizar dependencias o configurar overrides.

---

#### B11. Falta de Loading States Skeleton

**Impacto:** La experiencia de carga podría ser más fluida con skeletons en lugar de solo spinners.

**Recomendación:** Implementar skeletons para listas y detalles.

---

#### B12. Contraste de Colores No Verificado

**Impacto:** Posibles problemas de accesibilidad WCAG.

**Recomendación:** Auditar colores con herramienta de contraste (Lighthouse, axe-core).

---

## Checklist QA

### Verificado en Código ✅

| Item | Estado | Notas |
|------|--------|-------|
| TypeScript compila sin errores | ✅ Pass | 0 errores |
| Tests pasan | ✅ Pass | 59/59 tests |
| Build de producción exitoso | ✅ Pass | 2.37s |
| Lazy loading implementado | ✅ Pass | Todas las páginas |
| Code splitting | ✅ Pass | Firebase, Query, páginas |
| Manejo de errores API | ✅ Pass | ApiError class |
| Estados de carga | ⚠️ Parcial | Algunos componentes |
| Estados vacíos | ✅ Pass | EmptyState component |
| Validación de formularios | ✅ Pass | react-hook-form |
| PWA manifest | ✅ Pass | Completo |
| Service Worker | ✅ Pass | NetworkFirst para API |
| Persistencia offline | ✅ Pass | idb-keyval + TanStack Query |

### Asumido / No Verificable Sin Ejecución

| Item | Estado | Notas |
|------|--------|-------|
| Flujo completo de cuadre | ⚠️ Asumido | Requiere backend |
| Flujo de transferencias | ⚠️ Asumido | Requiere backend |
| Notificaciones push | ⚠️ Asumido | Requiere Firebase |
| Offline → Online sync | ⚠️ Asumido | Requiere prueba manual |
| Roles en vivo | ⚠️ Asumido | Requiere backend |

---

## Buenas Prácticas Identificadas ✅

### 1. Arquitectura Limpia
- Separación clara entre features, components, services
- Tipos TypeScript bien definidos
- Servicios encapsulados con interfaces claras

### 2. Gestión de Estado Moderna
- TanStack Query para server state
- Context API para auth y toast
- Estados locales minimizados

### 3. Seguridad Básica
- Tokens manejados por Firebase (producción)
- No hay secretos hardcoded en cliente
- Refresh de tokens automático en `apiClient`
- Session idle timeout implementado (7 días)

### 4. Performance
- Lazy loading de todas las páginas
- Code splitting de Firebase y TanStack Query
- Optimización de imágenes antes de upload
- PWA con caching estratégico

### 5. UX/UI
- Confirmaciones para acciones destructivas
- Toast notifications para feedback
- Tema claro/oscuro
- Responsive design (breakpoint 860px)
- Wizard móvil para creación de cuadres

### 6. Tests
- 16 archivos de test
- Cobertura de utils críticos (money, permissions, dates)
- Tests de servicios de autenticación

### 7. PWA
- Manifest completo
- Service Worker con NetworkFirst para API
- Cache de evidencias en IndexedDB
- Persistencia de queries entre sesiones
- Banner de actualización

### 8. Internacionalización
- Todo el texto en español
- Formato de moneda COP correcto
- Fechas en zona horaria Bogotá

---

## Backlog de Remediación Priorizado (Top 10)

| # | Prioridad | Hallazgo | Esfuerzo | Impacto |
|---|-----------|----------|----------|---------|
| 1 | 🔴 Alta | A3. Refactorizar CashCreatePage | Alto | Mantenibilidad |
| 2 | 🔴 Alta | A1. Documentar verificación de permisos server-side | Bajo | Seguridad |
| 3 | 🟠 Media | M2. Mejorar guardado de borrador | Medio | UX/Datos |
| 4 | 🟠 Media | B2. Implementar focus trap en Modal | Bajo | Accesibilidad |
| 5 | 🟠 Media | M4. Estados de carga para queries dependientes | Bajo | UX |
| 6 | 🟠 Media | M1. Retry con backoff en uploads | Medio | Resiliencia |
| 7 | 🟡 Baja | B5. Dimensiones en imágenes | Bajo | Performance |
| 8 | 🟡 Baja | M8. Resetear estado de modales | Bajo | UX |
| 9 | 🟡 Baja | B4. Labels en inputs de selección | Bajo | Accesibilidad |
| 10 | 🟡 Baja | B12. Auditar contraste de colores | Medio | Accesibilidad |

---

## Recomendaciones Adicionales

### Corto Plazo (siguiente sprint)
1. Agregar Lighthouse CI al pipeline de build
2. Configurar ESLint plugin de accesibilidad (`eslint-plugin-jsx-a11y`)
3. Documentar flujos de negocio en README o wiki

### Mediano Plazo
1. Aumentar cobertura de tests a componentes (actualmente solo utils)
2. Implementar E2E tests con Playwright o Cypress
3. Agregar Storybook para documentación de componentes

### Largo Plazo
1. Considerar migración a RSC cuando Vite lo soporte mejor
2. Evaluar monorepo si el proyecto crece
3. Implementar feature flags para rollouts graduales

---

## Conclusión

La aplicación **Carbones · Operación** es un frontend React de calidad profesional con una base sólida. Los principales puntos fuertes son la tipificación completa, la arquitectura modular, el manejo de estado con TanStack Query, y las capacidades PWA.

Las áreas de mejora se centran principalmente en:
1. **Refactorización** del componente `CashCreatePage` para mejor mantenibilidad
2. **Accesibilidad** con focus traps y etiquetas ARIA
3. **Documentación** de flujos de seguridad y permisos

El código está listo para producción con las advertencias mencionadas. Se recomienda abordar los hallazgos de severidad alta antes del próximo release mayor.

---

*Informe generado automáticamente. Revisión manual recomendada para validación de flujos de negocio.*
