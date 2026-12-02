# Remediación frontend — ítems 2–14

**Fecha:** 24 de septiembre de 2026 (hora América/Bogotá)  
**Rama:** `develop`  
**Alcance:** remediación local (sin CloudAgent / sin PR). El ítem 1 (CashCreatePage) ya estaba mergeado vía PR #3.

**Verificación final:** `npm test` → **23 archivos / 107 tests OK**; `npm run typecheck` → **sin errores**.

---

## Resumen por ítem

| Ítem | Estado | Pruebas | Cambio | Residual |
|------|--------|---------|--------|----------|
| 2 RoleGuard / permisos UI | Hecho | `routeAccess.test.ts` (matriz rol→ruta/menú) | Documentado SoT servidor; `routeAccess.ts` + menú con cierre del día; RoleGuards alineados a arrays compartidos | Autorización real sigue en backend (intencional) |
| 3 Token demo sessionStorage | Hecho | `demoSession.test.ts` + `authService.test.ts` | Store aislado `demoSession`; prod limpia clave y no la usa para `getIdToken` | Clave legacy `operation-token` conservada para no romper demos existentes |
| 4 Race guardado borrador | Verificado | Cubierto por `cashCreateHelpers.test.ts` (ítem 1) | Sin cambio productivo; debounce + generation cancel ya en `createDraftSaveManager` | — |
| 5 Invalidación queries | Hecho | `queryInvalidation.test.ts` | Helper `invalidateKeys` + keys específicas en mutaciones de pérdidas/gastos/correcciones/cuadre | Resto de mutaciones pueden migrar al helper de forma gradual |
| 6 Retry evidencia | Hecho | `uploadRetry.test.ts` | `withUploadRetry` solo red/5xx con backoff; integrado en `EvidenceUploader` | — |
| 7 Loadings incompletos | Hecho | (comportamiento UI; sin RTL) | Placeholders `…` / “Cargando…” en detalle de cuadre y lista mientras users/expenses cargan | Suspense boundaries no añadidos (fuera de alcance mínimo) |
| 8 COP parse/format | Hecho | `money.test.ts` actualizado | Regla única: pesos enteros; `.` nunca decimal; documentada en `COP_MONEY_RULE` | Pegar `150.50` ahora es `15050` (cambio de interpretación documentado) |
| 9 Modales reset | Hecho | — | `RequestCorrectionModal` e `ImportSalesModal` resetean al cerrar; ChangePassword ya resetaba al abrir | `CorrectionModal` (RHF) se monta fresco por uso puntual |
| 10 PWA SW update errors | Hecho | `swUpdateErrors.test.ts` | Log + toast con cooldown 60s; cableado en `register.ts` + `UpdateBanner` | — |
| 11 Modal focus trap | Hecho | `modalFocus.test.ts` | Escape, ciclo Tab, restore focus en `Modal` | Sin dependencia `focus-trap-react` (implementación propia mínima) |
| 12 Labels selects | Hecho | — | `MultiSelect`/`SearchSelect` con `aria-labelledby` + labels `sr-only` | FilterBar ya tenía `<label>` |
| 13 Evidence thumbs | Hecho | — | `width`/`height` 72 + `aspect-ratio: 1/1` en img y CSS | — |
| 14 Skeletons / contraste | Parcial | — | `ListSkeleton` en listas críticas (cuadres, bajas, gastos, cierres) | **Contraste WCAG:** diferido — requiere auditoría Lighthouse/axe; no se tocó paleta para evitar redesign |

---

## Detalle de cambios relevantes

### Ítem 2 — SoT servidor + matriz UI
- Nuevo `src/utils/routeAccess.ts`: documenta que el servidor es la fuente de verdad; RoleGuard/Sidebar solo ocultan UI.
- Gap claro corregido: enlace **Cierre del día** faltaba en el Sidebar (ya existía icono `day` y rutas `/app/cierre-dia`).
- RoleGuards de páginas usan arrays compartidos (`CASH_ROLES`, `DAY_ROLES`, etc.).

### Ítem 3 — Demo store
- Nuevo `src/services/demoSession.ts`.
- `authService` / `AuthContext` dejan de tocar `sessionStorage` con strings literales.
- Comentario en `DEMO_TOKEN_KEY`: solo demo.

### Ítem 5 — Invalidación
- `src/app/queryInvalidation.ts` con `cashMutationKeys`, `lossMutationKeys`, `expenseMutationKeys`, `correctionMutationKeys`.
- `LowCreatePage` ya no invalida `employees`/`products` al crear una baja (solo `losses`).

### Ítem 8 — COP
- `parseCOPInput` = misma semántica que `rawCOPFromInput` (dígitos / pesos enteros).
- Negativos siguen exigiendo `allowNegative: true`.

### Ítem 14 — Contraste (nota)
No se modificaron tokens de color (`--ink`, `--muted`, `--gold`, etc.). Se recomienda una pasada con Lighthouse/axe en tema claro y oscuro antes del próximo release mayor.

---

## Archivos tocados (principales)

- Nuevos: `routeAccess(.test).ts`, `demoSession(.test).ts`, `uploadRetry(.test).ts`, `modalFocus(.test).ts`, `queryInvalidation(.test).ts`, `swUpdateErrors(.test).ts`, `ListSkeleton.tsx`, este informe.
- Modificados: `Sidebar`, `Modal`, `EvidenceUploader`, `MultiSelect`, `SearchSelect`, `UpdateBanner`, `register.ts`, `money.ts`, RoleGuards de features, listas críticas, mutaciones seleccionadas, `AuthContext`/`authService`/`constants`, `index.css`.

---

## Criterios de éxito

- [x] Ítems 2–14 abordados o diferidos con razón
- [x] Tests verdes (107)
- [x] Typecheck limpio
- [x] Informe en `frontend/docs/frontend-audit-remediation-2-14.md`
- [x] Sin CloudAgent / sin PR
