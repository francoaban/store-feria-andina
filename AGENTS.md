# Feria Andina · instrucciones para agentes de IA

## Stack
- Front: React + TypeScript + Redux Toolkit (/web)
- Back: Node + Express + PostgreSQL (/api)

## Convenciones
- TypeScript estricto: no usar `any`.
- Nombres del dominio en español.
- Commits con Conventional Commits.
- Todas las consultas SQL deben estar parametrizadas exclusivamente con placeholders y parámetros enlazados. Está prohibido interpolar o concatenar valores en el SQL, incluso si parecen confiables.

## No hacer
- No agregar dependencias nuevas sin avisar.
- No leer ni modificar archivos .env.
