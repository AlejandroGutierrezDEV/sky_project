# Instrucciones para Agentes Autónomos — SkyProject

Este archivo define las reglas operativas, el flujo Git y los criterios de aceptación para cualquier agente de IA que opere sobre `sky_project`. Antes de planificar o editar código, lee obligatoriamente `GEMINI.md` para conocer el mapa de arquitectura del proyecto.

## 1. Autoría y Convenciones de Git (Obligatorio)

Todos los commits realizados en este repositorio deben quedar firmados exclusivamente a nombre del autor humano del proyecto:

1. Antes de realizar cualquier commit, verifica o configura la identidad local de Git:
   ```bash
   git config user.name "Alejandro Gutierrez"
   git config user.email "gutierrezvillalba.dev@gmail.com"
   ```
2. **Prohibido** añadir líneas `Co-authored-by:`, firmas de agentes o referencias a herramientas de IA en los mensajes de commit, PRs o comentarios de código.
3. **Regla 2 Construir : 1 Consolidar:** Trabaja con ramas cortas desde `main` (`feat/...`, `fix/...`). Tras mergear **2** ramas de funcionalidad (`feat/...`), abre obligatoriamente **1** rama de consolidación (`refactor/...` o `chore/...`) para ejecutar `/auditar`, limpiar código muerto y vigilar el tamaño de `src/App.tsx`.
4. Redacta commits y Pull Requests en **español** siguiendo *Conventional Commits* (`feat:`, `fix:`, `refactor:`, `docs:`, `test:`, `chore:`).

## 2. Reglas de Ejecución y Alcance

- **Idioma español estricto:** Todo el código nuevo o refactorizado (componentes, hooks, servicios, funciones, variables, tipos, comentarios y textos de UI) debe escribirse en **español**.
- **TypeScript y linter:** Prohibido usar `any`, `@ts-ignore` o `eslint-disable`. Importa siempre tipos explícitos (`import type { ... }`).
- **Alcance quirúrgico:** Modifica únicamente los archivos necesarios para la tarea. Si eliminas o consolidas un módulo antiguo, actualiza todas sus importaciones y tests asociados para no dejar código muerto en `src/`.

## 3. Verificación Obligatoria (Criterio de Aceptación)

Ninguna tarea se considera terminada si alguno de estos 4 comandos base falla o introduce advertencias nuevas:
1. `npm run lint`
2. `npx tsc --noEmit`
3. `npm test`
4. `npm run build`
5. `npm run test:visual` *(obligatorio como 5.ª validación cuando la rama modifique `src/components/`, `src/index.css`, `src/utils/skyCanvasRenderer.ts`, `src/utils/astronomia/lodBoveda.ts`, `src/utils/rendimientoMovil.ts`, temas visuales o tipografías; disponible también el comando unificado `npm run verificar`)*.

### Automatización CI, hook `pre-push` y plantilla PR

- **Integración continua:** `.github/workflows/ci-verificacion.yml` ejecuta automáticamente en GitHub Actions las 5 validaciones en ramas activas y Pull Requests hacia `main`.
- **Freno local `pre-push`:** activa una única vez en tu copia local el hook nativo `.githooks/pre-push` (sin dependencias externas) ejecutando `npm run preparar:hooks`.
- **Plantilla de Pull Request:** `.github/pull_request_template.md` centraliza la lista de control obligatoria de arquitectura, temas, ciclo 2:1 y verificación.
