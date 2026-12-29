# Migraciones de Feria Andina API

Las migraciones viven en este directorio como archivos `NNNN_descripcion.sql`
y las aplica el migrador automático al arrancar la API
(ver [`../src/migrador.ts`](../src/migrador.ts)).

## Numeración

El conjunto vigente es:

| Nº     | Archivo                                 | Qué hace |
| ------ | --------------------------------------- | -------- |
| `0001` | `0001_init.sql`                         | Esquema inicial: cooperativas, productos y pedidos. |
| `0003` | `0003_envio.sql`                        | Agrega `pedidos.costo_envio` con `CHECK` ≥ 0. |
| `0004` | `0004_compras_y_reservas.sql`           | Compras, estados, historial e idempotencia de compras. |
| `0005` | `0005_usuarios_y_sesiones.sql`          | Usuarios, roles y sesiones HttpOnly. |
| `0006` | `0006_estados_pedidos_rf4.sql`          | Normaliza estados a recibido/preparado/entregado. |

### ¿Por qué falta `0002`?

El archivo `0002_rol_app.sql` existió en la rama `main` por un tiempo. En el
commit `af37885` se **movió** a [`../scripts/crear_rol_app.sql`](../scripts/crear_rol_app.sql)
porque crea un **rol PostgreSQL** (operación de DBA) y debe correrse una
sola vez por instancia con un usuario con privilegios de `CREATEROLE`.

Como el migrador corre con el rol de aplicación y éste **no tiene**
`CREATEROLE` ni debe tenerlo (principio de mínimo privilegio), sacar
el archivo del flujo automático fue intencional. Para no reinsertar un
`0002` nuevo en un slot que algunas bases ya aplicaron, la numeración
se dejó con el hueco visible y documentado.

**No reutilizar `0002`** para una migración nueva: usar el siguiente
número libre (hoy, `0005`).

## Convenciones

- Nombre: `NNNN_descripcion_en_snake_case.sql`, `NNNN` con 4 dígitos.
- Idempotencia donde sea razonable (`IF NOT EXISTS`, `DO $$ … $$`).
- SQL parametrizado solo donde haya datos variables; estos archivos son
  DDL puro: no mezclar seeds que dependan de valores del entorno.
- Scripts que requieran privilegios de superusuario o de DBA no van
  acá: van a [`../scripts/`](../scripts/) con instrucciones de uso.
- Toda migración se aplica una sola vez; el migrador registra el estado
  en una tabla de control (ver `migrador.ts`). No editar un archivo ya
  aplicado: crear uno nuevo que haga el cambio incremental.
