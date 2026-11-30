---
description: Ejecuta la auditoría de consolidación (Regla Git 2:1) sobre SkyProject verificando SSOT, archivos legacy, App.tsx, zonas IANA y validación de producción.
---

Ejecuta una auditoría completa de consolidación sobre `sky_project` siguiendo estas fases en orden:

1. **Lectura de estándares:** Lee `AGENTS.md` y `GEMINI.md` en la raíz del proyecto para aplicar todas las reglas vigentes.
2. **Control de flujo Git (Regla 2:1) y autoría:**
   - Ejecuta `git status` y `git log -n 6 --oneline --graph` para verificar si toca consolidar tras 2 ramas `feat/...` y comprobar que todos los commits recientes respetan la autoría limpia de Alejandro Gutierrez sin menciones a IA.
3. **Auditoría de arquitectura SSOT y código muerto:**
   - Revisa `src/data/`, `src/core/`, `src/components/`, `src/hooks/` y `src/utils/` buscando archivos no importados, catálogos paralelos o cualquier rastro de los módulos legacy eliminados (`brightStars.ts`, `messierCatalog.ts`, `starCatalog.ts`, `CompassWidget.tsx`).
   - Comprueba el número de líneas y estados (`useState`) de `src/App.tsx`; si supera ~400–500 líneas o acumula más de 6 estados relacionados, propón extraerlos a contexto o a un custom hook dedicado.
   - Verifica que no existan llamadas sin zona IANA (`getHours()`, `setHours()`, `toLocaleTimeString()` sin timezone) ni cálculos pesados del día civil ligados al reloj por segundo del *Time-Lapse*.
   - Comprueba que no haya usos de `any`, `@ts-ignore`, `eslint-disable` ni diálogos nativos (`alert`, `confirm`, `prompt`).
4. **Validación de producción:** Ejecuta en terminal y reporta el resultado exacto de:
   - `npm run lint`
   - `npx tsc --noEmit`
   - `npm test`
   - `npm run build`
5. **Informe final:** Entrega un resumen estructurado por prioridad (Crítico / Mejora / Limpio) sin modificar archivos todavía hasta que yo confirme qué refactorizaciones aplicar.