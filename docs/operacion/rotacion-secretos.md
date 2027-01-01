# Rotación de secretos · Feria Andina API

Este documento lista los secretos que opera la API, cómo generarlos, cuándo
rotarlos de forma rutinaria y qué hacer ante una filtración (incidente).

Ninguno de estos valores vive en el repositorio: `.env` está en `.gitignore`
y `api/.env.example` sólo documenta los nombres de las variables.

## Inventario

| Secreto               | Dónde vive               | Qué rompe si se filtra                                   |
|-----------------------|--------------------------|----------------------------------------------------------|
| `PGPASSWORD`          | `api/.env`, PostgreSQL   | Acceso lectura/escritura a **todas** las cooperativas    |
| `ADMIN_TOKEN`         | `api/.env`               | Acceso a endpoints administrativos                        |
| `TRACKING_TOKEN_KEY`  | `api/.env`               | Lectura de los tokens de seguimiento emitidos con esa clave |

Las cookies de sesión (`feria_sesion`) no son secretos estáticos: se emiten
por usuario y se invalidan borrando el registro de sesión en la base.

## Cadencia rutinaria

| Secreto               | Cada cuánto  | Trigger adicional                                |
|-----------------------|--------------|--------------------------------------------------|
| `PGPASSWORD`          | 90 días      | Baja de alguien con acceso a infra               |
| `ADMIN_TOKEN`         | 90 días      | Baja de alguien con acceso al panel admin        |
| `TRACKING_TOKEN_KEY`  | 180 días     | —                                                |

Anotar cada rotación en la bitácora de operación con fecha, responsable y
entornos actualizados. No registrar los valores viejos en la bitácora.

## Cómo generar valores

```bash
# ADMIN_TOKEN · 32 caracteres, alfanumérico + símbolos URL-safe.
node -e "console.log(require('node:crypto').randomBytes(32).toString('base64url'))"

# TRACKING_TOKEN_KEY · 32 bytes en base64 (clave AES-GCM).
node -e "console.log(require('node:crypto').randomBytes(32).toString('base64'))"

# PGPASSWORD · 32+ caracteres aleatorios.
node -e "console.log(require('node:crypto').randomBytes(24).toString('base64url'))"
```

El `config.ts` valida largo mínimo y decodificación base64 al arrancar:
si el valor es inválido el proceso falla rápido en vez de arrancar con
un secreto débil.

## Rotación sin downtime

### `PGPASSWORD`

PostgreSQL acepta una sola contraseña por rol. El camino limpio es:

1. `ALTER ROLE feria_andina RENAME TO feria_andina_viejo;` (conserva
   las conexiones abiertas con la contraseña vieja).
2. `CREATE ROLE feria_andina LOGIN PASSWORD '<nuevo>' IN ROLE feria_andina_viejo;`
3. Desplegar la API con el nuevo `PGPASSWORD`.
4. Después de confirmar que no queda tráfico del pool viejo:
   `DROP OWNED BY feria_andina_viejo; DROP ROLE feria_andina_viejo;`.

Para rotaciones de rutina, con ventana de mantenimiento breve, basta:

1. `ALTER ROLE feria_andina WITH PASSWORD '<nuevo>';`
2. Desplegar la API.
3. Reiniciar los workers existentes (el pool se reconecta con el nuevo
   valor ya presente en `process.env`).

### `ADMIN_TOKEN`

No tiene estado asociado; basta desplegar la API con el valor nuevo y
comunicar el cambio a las personas que operan el panel admin. El `config.ts`
valida que tenga al menos 32 caracteres.

### `TRACKING_TOKEN_KEY`

Los tokens de seguimiento se cifran con esta clave dentro de una ventana
de idempotencia corta. Rotar tiene el costo de invalidar los tokens
emitidos con la clave anterior (clientes ven un pedido nuevo como
"no encontrado" si llega con un token viejo).

Para rotar en rutina:

1. Coordinar con el flujo de negocio: idealmente en horario valle.
2. Generar la nueva clave.
3. Desplegar la API con `TRACKING_TOKEN_KEY` nuevo.
4. Avisar a las cooperativas que los enlaces de seguimiento generados
   antes del despliegue dejan de funcionar.

Si en el futuro se necesita rotación sin invalidar tokens viejos, habría
que agregar `TRACKING_TOKEN_KEY_ANTERIOR` y cambiar el descifrado para
probar ambas claves (y el cifrado para usar sólo la nueva). No está
implementado hoy.

## Respuesta a incidente (secret filtrado)

1. **Contener**: rotar el secreto inmediatamente en producción usando el
   procedimiento de arriba, sin esperar ventana de mantenimiento.
2. **Revocar sesiones activas**: para `PGPASSWORD`, matar todas las
   conexiones abiertas con
   `SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE usename = 'feria_andina_viejo';`
   después del paso 1.
3. **Auditar uso previo**:
   - Para `PGPASSWORD`: revisar `pg_stat_activity` y logs de conexión
     (ver `log_connections` en `postgresql.conf`). Si el servidor no
     logueaba conexiones, asumir lo peor y auditar tablas sensibles
     (`usuarios`, `pedidos`) con el `updated_at`.
   - Para `ADMIN_TOKEN`: `grep` sobre los logs de la API los últimos
     accesos a rutas `/admin/*` (se registran con `registrar` y el
     `requestId` permite correlacionar en una sola traza).
   - Para `TRACKING_TOKEN_KEY`: listar los pedidos recientes y cruzar
     con patrones de acceso anómalos (muchos "seguimiento de pedido"
     desde una sola IP en poco tiempo).
4. **Registrar el incidente** en la bitácora con: qué secreto, ventana
   estimada de compromiso, impacto evaluado, acciones tomadas, y si se
   notificó a terceros.
5. **Revisar qué lo permitió**: ¿terminal con `.env` en claro?, ¿commit
   accidental?, ¿fuga desde CI? — y cerrar esa vía.

## Qué **no** hacer

- Nunca poner un secreto en el `.env.example`, en una issue o PR, ni en
  un log.
- Nunca reutilizar el mismo `TRACKING_TOKEN_KEY` entre entornos
  (staging y producción deben ser distintos).
- Nunca generar secretos "a mano" (teclado): usar siempre `randomBytes`.
- Nunca commitear el `.env` aun sabiendo que `.gitignore` lo cubre: si
  aparece en el working tree fuera del lugar esperado, moverlo antes de
  usar `git add`.

## Checklist post-rotación

- [ ] `.env` actualizado en cada entorno (dev, staging, producción).
- [ ] Secreto antiguo revocado en el sistema emisor (DB, panel admin).
- [ ] API reiniciada y health check verde.
- [ ] Un pedido de prueba end-to-end funciona.
- [ ] Entrada en la bitácora con fecha, responsable y motivo.
