# Feria Andina · instrucciones para Copilot

Estas reglas son las mismas que las de [AGENTS.md](../AGENTS.md). Si difieren, manda AGENTS.md.

## Stack
- Front: React + TypeScript + Redux Toolkit (`web/`).
- Back: Node + Express + PostgreSQL (`api/`).

## Convenciones
- TypeScript estricto: no usar `any`.
- Nombres del dominio en español.
- Commits con Conventional Commits.
- Guía completa: `docs/architecture/` (en especial `03-development-guidelines.md` y `09-project-conventions.md`).

## No hacer
- No agregar dependencias nuevas sin avisar.
- No leer ni modificar archivos `.env`.

## Antes de terminar
- `npm run lint && npm run typecheck && npm test`
