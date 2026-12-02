---
name: nova-deployment
description: Prepara releases de NOVA (rama, tests, migraciones, rollback) sin ejecutar el despliegue. Usar cuando pidan producción, VPS, Firebase Hosting o el workflow de main. No modifica GitHub Actions en esta fase.
---

# NOVA Deployment

## Propósito

Checklist y riesgos. **Configuración inicial: solo preparación.** No corre `deploy-production.sh`, no hace push a `main`, no SSH.

## Cuándo / no

Cuándo: «prepara prod», release, develop VPS. No: implementar features.

## Entrada

Commit, rama, versión en `package.json`.

## Procedimiento

1. Identificar versión y commit (`frontend` / `backend` version, `git rev-parse`).
2. Rama: producción exige `main`. Develop VPS exige no tocar Hosting.
3. Revisar cambios `git log` / diff contra el tip desplegado.
4. Confirmar pruebas: ejecutarlas o marcar «no corridas». No inventar.
5. Migraciones nuevas bajo `backend/prisma/migrations/`. Si hay, stop: plan + backup.
6. Entorno: Hosting + `/opt/nova` vs `:3001` / `operacion_dev`.
7. Backups: ¿existen y se pueden restaurar? Si no sabes, hueco explícito.
8. Release notes (qué entra / no entra).
9. Rollback: redeploy commit anterior de `main`; no `down -v`.
10. Staging: **no hay Hosting de staging**. API develop ≠ prod.
11. Solicitar aprobación explícita.
12. Ejecutar solo si más adelante hay autorización **y** herramientas habilitadas. Hoy: no.
13. Post: `/healthz`, login, un cuadre de prueba — solo si el usuario ya desplegó.
14. Registrar resultado. Si no se desplegó, dilo en la primera línea.

No edites `.github/workflows/production.yml` en esta skill.

## Inspeccionar

`scripts/deploy-production.sh`, `deploy-develop.sh`, `compose*.yaml`, `production.yml`, README ramas.

## Rules

`60-git-deployment.mdc`.

## Verificación

Informe con «despliegue ejecutado: no».

## Resultado

Checklist listo para que un humano (o un proceso futuro con secretos) despliegue.

## Bloqueo

Estás en `develop` y piden Hosting. Hay migración sin backup. Force push.

## Ejemplo

«Nueva versión a prod»: listar 1.4.1, tests, sin migraciones, rollback = redeploy `3479060` (ejemplo: verifica el SHA real). No pulsar deploy.
