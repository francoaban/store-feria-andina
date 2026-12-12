# 07 · Skills, agentes y herramientas

## 1. Criterio

El proyecto es chico (~600 líneas de código propio) y una sola persona lo mantiene con asistencia de IA. Cada skill o agente consume contexto y tokens, así que **solo se recomienda lo que resuelve un problema detectado en 01-project-analysis**. Antes de instalar algo nuevo, se verifica si lo cubren los skills ya disponibles o una instrucción en AGENTS.md.

## 2. Skills ya disponibles en el entorno (no requieren instalación)

| Skill | Funcionalidad | Problema que resuelve | Cuándo usarlo | Veredicto |
|---|---|---|---|---|
| `code-review` | Revisa el diff o un PR buscando bugs y violaciones de AGENTS.md | Paso 13 de la metodología | Antes de cada commit o PR no trivial | **Usar siempre** |
| `security-review` | Revisión de seguridad del diff de la rama | H1, H2 y checkout futuro | PR que toque la API, la entrada de datos, la auth o los pagos | **Usar** |
| `security-audit` | Auditoría completa del código | Revisión integral antes de producción | Una vez antes del primer despliegue, y luego por hito | Usar en hitos |
| `simplify` | Limpieza y simplificación del código cambiado | Evitar sobreingeniería y duplicación | Después de implementar algo mediano | Opcional |
| `design:accessibility-review` | Auditoría WCAG | H11 | Al cerrar cada pantalla | **Usar** |
| `design:design-system` | Auditoría y documentación de tokens y componentes | H12 (colores hardcodeados) | Al crear `tokens.css` y los componentes base | Usar en P2 |
| `design:design-critique` | Crítica de jerarquía y usabilidad | Revisión visual | Con capturas de pantalla nuevas | Opcional |
| `design:ux-copy` | Microcopy, errores, estados vacíos | Mensajes de error y confirmaciones | Al diseñar los estados de error y vacío | Usar en P2 |
| `frontend-design` | Dirección estética | Evitar una UI genérica | Pantallas nuevas (detalle, checkout) | Usar en P3 |
| `read-docs` / `context7-cli` | Documentación actualizada de librerías | APIs nuevas (Express 5, RTK 2, React 19, Vite 8, Vitest 5) | Antes de usar una API que no se usó antes en el repo | **Usar** |
| `run` | Levanta la app y la verifica | Validar criterios de aceptación en la app real | Al cerrar una funcionalidad visual | Usar |
| `init` | Genera CLAUDE.md | — | No hace falta: ya existe AGENTS.md. Como mucho, un CLAUDE.md con `@AGENTS.md`. | No usar |
| `hive-mind-council` | Orquesta 6 roles con traspasos | — | Demasiado costoso para este tamaño de proyecto | **No usar** |
| `neon:*` | Postgres serverless de Neon | Hosting de la BD | Solo si se elige Neon para desplegar | Decidir en P3 |
| `find-skills` | Descubre skills instalables | — | Si aparece una necesidad que nada de lo anterior cubre | Bajo demanda |

**Conclusión:** con lo disponible se cubren los 12 ejes pedidos (arquitectura, React, UI/UX, responsividad, TypeScript, back, BD, OWASP, testing, revisión de código, rendimiento y documentación). **No es necesario instalar ningún skill nuevo ahora.** Las áreas de TypeScript, back, BD y rendimiento se cubren con estas guías, `read-docs` y `code-review`.

### Herramienta con problemas
- **MCP de Playwright**: está configurado, pero en esta sesión **no logró conectarse** (timeout). Va a ser útil para verificar la UI en distintos viewports y para el E2E (P3). Conviene revisar su configuración con `/mcp`.

## 3. Agentes especializados

### 3.1 Evaluación de cada rol propuesto

| Agente | ¿Crearlo? | Justificación |
|---|---|---|
| Software Architect | **No** | El agente integrado `Plan` y estos documentos cumplen el rol. |
| Frontend Developer | **No** | Es el agente principal. Las reglas están en 03, 04 y 09. |
| Backend Developer | **No** | Ídem. La API es pequeña. |
| UI/UX Designer | **No** | Lo cubren los skills `design:*` y `frontend-design`. |
| Security Auditor | **No** | Lo cubren los skills `security-review` y `security-audit`. |
| QA Engineer | **Quizás (P2)** | Solo si escribir tests de integración de la API se vuelve repetitivo. |
| Code Reviewer | **No** | Lo cubre el skill `code-review`. |

### 3.2 Recomendación
**Ningún agente personalizado por ahora.** Crear siete agentes duplicaría lo que ya hacen los skills, multiplicaría los tokens (cada subagente arranca en frío y vuelve a leer el contexto) y fragmentaría las convenciones.

Si en el futuro hace falta uno, el primer candidato es:

```markdown
# .claude/agents/qa-feria.md (borrador, NO creado)
---
name: qa-feria
description: Escribe y revisa tests de integración (web con Testing Library por rol; api con crearApp + fetch) según docs/architecture/06-testing-strategy.md.
tools: Read, Grep, Glob, Edit, Write, Bash
---
Seguí 06-testing-strategy.md y 09-project-conventions.md. No agregues dependencias. Nombres en español.
```

## 4. Instrucciones para agentes: ajustes sugeridos

1. **`.github/copilot-instructions.md`**: hoy contiene un informe comparativo y Copilot lo inyecta como instrucciones. Propuesta: mover el informe a `docs/informes/comparativa-m1.md` y dejar en su lugar las mismas reglas de AGENTS.md, o una referencia a ellas.
2. **AGENTS.md**: agregar una sección "Antes de terminar" con `npm run lint && npm run typecheck && npm test` y un enlace a `docs/architecture/`.

## 5. Herramientas de calidad: recomendación

| Herramienta | ¿Necesaria? | Motivo |
|---|---|---|
| `typescript-eslint` | **Sí (P1)** | Sin ella, ESLint no analiza ningún archivo del proyecto real. |
| `eslint-plugin-jsx-a11y` | Recomendable (P2) | Detecta problemas como los `aria-label` inválidos encontrados. |
| Prettier | Recomendable (P2) | Formato consistente entre personas y agentes. |
| Husky / lint-staged | No por ahora | CI alcanza. Se puede reconsiderar si se cuelan errores. |
| Playwright | Sí, en P3 | E2E y pruebas en viewports. |
| SonarQube u otros SAST | No | Desproporcionado. `code-review`, `security-review` y `npm audit` alcanzan. |
| Storybook | No | Hay pocos componentes. Reconsiderar si se superan ~15 componentes base. |
