# Informe de Remediación: CashCreatePage God Component

## Problema

El componente `CashCreatePage.tsx` (~540 líneas) era un "god component" con múltiples responsabilidades mezcladas:

1. **Guardado de borrador con debounce**: Lógica compleja de debounce (800ms), manejo de generaciones para cancelar guardados obsoletos, y limpieza al desmontar.
2. **Validación por paso del wizard**: Validación específica para cada paso (duplicado de jornada, evidencia de datáfono, transferencias, tirilla POS).
3. **Flujo de envío**: Construcción de payload, mutación con React Query, navegación post-éxito.
4. **Restauración de borradores**: Carga de drafts desde localStorage y desde el servidor.

Esta mezcla de responsabilidades dificultaba:
- Pruebas unitarias de la lógica individual
- Mantenimiento y comprensión del código
- Reutilización de la lógica en otros contextos

---

## Pruebas Añadidas

Se crearon **29 nuevos tests** en `cashCreateHelpers.test.ts` cubriendo:

### Validación por paso (`validateStep`)
- ✅ Error si hay duplicado en jornada normal
- ✅ Error específico si hay duplicado con "Todo el día"
- ✅ Pasa si no hay duplicado
- ✅ Error si no hay fotos de datáfono
- ✅ Error si transferCOP > 0 pero no hay fotos
- ✅ Pasa si transferCOP es 0 sin fotos
- ✅ Error si no hay foto de POS
- ✅ Vacío para pasos sin validación bloqueante (4 y 5)

### Validación global (`findBlockingValidation`)
- ✅ Retorna undefined si todos los pasos pasan
- ✅ Retorna el primer error encontrado
- ✅ Retorna error del paso 1 si paso 0 pasa

### Construcción de payloads
- ✅ `buildDraftPayload` sin campos de admin cuando `asAdmin=false`
- ✅ `buildDraftPayload` incluye campos de admin cuando `asAdmin=true`
- ✅ `buildSubmitPayload` construye payload completo
- ✅ `buildSubmitPayload` incluye cashier y creation_reason solo si `asAdmin=true`

### Debounce con cancelación de generaciones (`createDraftSaveManager`)
- ✅ Ejecuta save después del debounce (800ms)
- ✅ Cancela saves anteriores si se llama schedule de nuevo (ediciones rápidas)
- ✅ Ignora callbacks de generaciones stale después de `cancel()`
- ✅ No cambia estado a saved/error si generación cambió durante la llamada
- ✅ Reporta error si save falla

---

## Cambio Mínimo

### Archivos nuevos creados:

| Archivo | Líneas | Propósito |
|---------|--------|-----------|
| `cashCreateHelpers.ts` | 207 | Funciones puras: validación, construcción de payloads, manager de debounce |
| `cashCreateHelpers.test.ts` | 346 | 29 tests unitarios |
| `useCashDraft.ts` | 178 | Hook: guardado de borrador con debounce y restauración |
| `useCashValidation.ts` | 45 | Hook: validación por paso con contexto memoizado |
| `useCashSubmission.ts` | 51 | Hook: mutación de envío y navegación |

### Archivo modificado:

| Archivo | Antes | Después | Reducción |
|---------|-------|---------|-----------|
| `CashCreatePage.tsx` | ~540 | 488 | ~10% (lógica movida a hooks) |

### Principios seguidos:

1. **TDD**: Tests escritos PRIMERO, luego extracción
2. **Hooks-first**: Preferir hooks sobre subcomponentes
3. **Funciones puras**: Lógica extraída a funciones testables sin dependencias de React
4. **Sin cambios de UX**: Mismos pasos, campos, mensajes de validación y llamadas API

---

## Resultado de Tests

```
 Test Files  17 passed (17)
      Tests  82 passed (82)
   Duration  870ms
```

**TypeScript typecheck**: ✅ Pasa sin errores

---

## Riesgo Residual

| Riesgo | Mitigación | Nivel |
|--------|------------|-------|
| Regresión en flujo de borrador | Tests cubren debounce y cancelación de generaciones stale | Bajo |
| Regresión en validación | Tests cubren todos los casos por paso | Bajo |
| Comportamiento de limpieza al desmontar | Hook `useCashDraft` preserva la lógica original con refs | Bajo |
| Restauración de draft del servidor | Hook `useCashDraft` llama `onRestoreDraft` callback | Bajo |

### No cubierto por tests unitarios (requiere tests de integración/E2E):
- Renderizado del wizard mobile vs desktop
- Interacción con EvidenceUploader
- Flujo completo de confirmación con ConfirmDialog

---

## Commits

| SHA | Descripción |
|-----|-------------|
| `1494346` | test(cuadres): add unit tests for CashCreatePage helpers |
| `7707ba2` | refactor(cuadres): extract hooks from CashCreatePage god component |

---

## Rama

**`cursor/cash-create-page-refactor-3b43`**

**⚠️ NO SE ABRIÓ PULL REQUEST** (según restricción del usuario)
