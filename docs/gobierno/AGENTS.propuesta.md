# AGENTS.md (propuesta — no copiar a la raíz hasta aprobación)

Este archivo rige a cualquier agente que trabaje en NOVA / Carbones · Operación.

## Producto

El código en producción opera **un restaurante** (Carbones y Parrilla): cuadres, gastos, bajas, reportes y evidencias. NOVA es el nombre de la evolución a SaaS. No asumas Organization, billing, pedidos ni white-label: no existen.

Lee `docs/BASELINE-NOVA.md` antes de cambiar arquitectura.

## Ramas y despliegue

- `main` es producción. `develop` es integración.
- No hagas push, merge a `main` ni deploy salvo instrucción explícita.
- Producción: `./scripts/deploy-production.sh` o el workflow de GitHub, solo desde `main`.
- Develop VPS: `./scripts/deploy-develop.sh`. No toca Hosting ni la base `operacion`.
- Prohibido: `docker compose down -v`, `git push --force`, `git reset --hard`, `git clean -fd`.

## Datos

- No ejecutes migraciones sobre bases reales.
- No reescribas migraciones ya aplicadas.
- No abras sesiones SQL de producción para «arreglar» filas.
- No cambies secretos, `.env` ni `firebase-admin.json`.

## Diseño y marca

- Al integrar `main` en `develop`, conserva el diseño de develop e incorpora el arreglo funcional.
- Inventario de marca: `docs/inventario/BRANDING-CARBONES.md`. No renombres Carbones de paso.

## Multiempresa

No implementes `organizationId` ni cambies Prisma sin un ADR aceptado y una orden explícita. Propuesta: `docs/saas/ARQUITECTURA-SAAS.md`.

## Calidad

- Backend: permiso + sede (o membresía) en cada escritura.
- Frontend: verifica la UI en el navegador si cambias layout o flujo.
- Añade o actualiza pruebas del comportamiento que toques.
- Responde en español.
