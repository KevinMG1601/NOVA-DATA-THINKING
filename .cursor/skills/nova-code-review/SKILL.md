---
name: nova-code-review
description: Revisa un diff de NOVA antes de integrar (requisito, diseño, permisos, API, tests, secretos). Usar en PRs o al pedir review. No aprueba solo porque compile.
---

# NOVA Code Review

## Propósito

Hallazgos por impacto, con archivo y línea.

## Cuándo / no

Cuándo: «revisa el PR», pre-merge, qa/security piden review. No: implementar el fix salvo que te lo pidan aparte.

## Entrada

`git diff` de la rama respecto a `develop` o `main`. No asumas cuál: comprueba.

## Procedimiento

1. `git status` y `git diff` contra la base real (`develop` o `main`).
2. Recorrer el checklist.
3. Priorizar hallazgos.
4. Veredicto.

## Checklist

- ¿Cumple el requerimiento / PRD?
- ¿Respeta módulos (`features/`, `modules/`)?
- ¿Duplica un helper existente?
- ¿El fix borró layout, filtros o BrandLockup?
- ¿AuthZ en backend? ¿Sede?
- ¿API compatible con `services/*`?
- ¿Errores con `AppError` / mensaje, no `0`?
- ¿Tests del comportamiento nuevo?
- ¿Secretos, claves Firebase nuevas en YAML?
- ¿Dependencias nuevas justificadas?
- ¿Diff fuera de alcance?

Prioridad: Crítico / Alto / Medio / Bajo / Nit.

Compilar no es aprobar. Un 187/187 ajeno al diff no cubre el cambio.

## Inspeccionar

Diff, tests tocados, `package.json` si cambió lockfile.

## Rules

Las que apliquen por glob (`10`/`20`/`30`) + `00` + `40` si hay authz.

## Verificación

Cada hallazgo: path:línea. Distingue bloqueante vs opcional.

## Resultado

Veredicto: listo / listo con nits / no integrar. Siguiente agente si hay que corregir.

## Bloqueo

No hay diff. Se pide «aprueba para subir a main» con H6 tocado y sin test.

## Ejemplo

PR de FilterBar: si eliminó `DateRangePicker`, bloqueante (rompe mes vigente). Si solo CSS móvil, nit de contraste.
