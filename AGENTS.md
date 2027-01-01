# Instrucciones para Agentes Autónomos — ConSidera Astro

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
- **División de tareas pesadas:** si una funcionalidad mezcla núcleo complejo (`astronomy-engine`, `<canvas>` 2D/3D, proyección esférica o matemática óptica) con integración UI/CSS y specs E2E, o agrupa varios sub-bloques (`> ~5` archivos de producción en `src/`), divídela en **2 fases secuenciales** dentro de la misma rama (1.ª: núcleo puro + tests unitarios; 2.ª: UI/estado + `tests/e2e/` + cierre) para reducir contexto, evitar regresiones y optimizar la cuota.

## 3. Verificación Obligatoria (Criterio de Aceptación)

Ninguna tarea se considera terminada si alguna de estas **4 validaciones rápidas locales** falla o introduce advertencias nuevas:
1. `npm run lint` *(valida también `tests/e2e/*.spec.ts`)*
2. `npx tsc --noEmit` *(tipa también `tests/e2e/*.spec.ts`)*
3. `npm test` *(incluye `regresionFiltroRojo.test.ts`)*
4. `npm run build`

Además, cuando la rama modifique `src/components/`, `src/index.css`, `src/utils/skyCanvasRenderer.ts`, `src/utils/astronomia/lodBoveda.ts`, `src/utils/rendimientoMovil.ts`, temas visuales o tipografías:
- **Cobertura visual obligatoria:** crea o amplía la spec correspondiente en `tests/e2e/` (sin relajar umbrales ni añadir `.skip`/`.only`).
- **Ejecución completa de `npm run test:visual`:** se delega al check de **GitHub Actions** en el Pull Request hacia `main` (en local ejecuta únicamente la spec puntual afectada si estás depurando un fallo o el usuario lo solicita expresamente; también está disponible el comando unificado `npm run verificar`).

### Automatización CI, hook `pre-push` y plantilla PR

- **Integración continua:** `.github/workflows/ci-verificacion.yml` ejecuta automáticamente en GitHub Actions las 5 validaciones (`lint`, `tsc --noEmit`, `test`, `build` y `test:visual`) en push a `main`, Pull Requests hacia `main` y `workflow_dispatch`.
- **Freno local `pre-push`:** si activas en tu copia local el hook nativo `.githooks/pre-push` (sin dependencias externas) ejecutando `npm run preparar:hooks`, ten en cuenta que este hook sigue ejecutando `npm run verificar` completo (Playwright incluido) antes de cada push.
- **Plantilla de Pull Request:** `.github/pull_request_template.md` centraliza la lista de control obligatoria de arquitectura, temas, ciclo 2:1 y verificación.
