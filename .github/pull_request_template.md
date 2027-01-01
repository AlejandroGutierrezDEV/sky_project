## Resumen del cambio

- **Objetivo:** <!-- Describe brevemente qué resuelve o incorpora esta rama -->
- **Tipo de rama (ciclo Git 2:1):** <!-- feat / fix / refactor / chore / docs -->

## Lista de verificación

### Arquitectura y alcance
- [ ] Cumplimiento de SSOT y alcance quirúrgico (`src/App.tsx` ligero, sin código muerto ni dependencias innecesarias).
- [ ] Identificadores técnicos conservados intactos (`skyproject_*`, `com.skyproject.app` y esquema de copia de seguridad).
- [ ] Cálculos dependientes del día civil separados por `claveDiaCivil` en zona horaria IANA explícita y compatibilidad preservada con `document.hidden` y `prefers-reduced-motion`.

### UI, temas y pruebas visuales
- [ ] Si esta rama modifica UI, estilos CSS, tipografía, temas o `<canvas>`, se ha ampliado la cobertura en `tests/e2e/` y `regresionFiltroRojo.test.ts` sin relajar umbrales.
- [ ] Verificados los 3 temas (`oscuro`, `claro`, `rojo` sobre `#000000`), áreas táctiles mínimas `min-h-11` y diseño adaptable en `360–390 px`. *(Marcar como N/A si la rama no modifica UI.)*

### Gobernanza y verificación obligatoria
- [ ] Ciclo Git 2:1 respetado (máximo 2 ramas `feat/...` antes de abrir `refactor/...` o `chore/...`) y autoría de commits limpia en español (*Conventional Commits*).
- [ ] Las 4 validaciones rápidas locales pasan sin advertencias nuevas (`npm run lint`, `npx tsc --noEmit`, `npm test`, `npm run build`) y el check Playwright (`npm run test:visual`) figura en verde en GitHub Actions.
