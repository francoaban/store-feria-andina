-- Rol mínimo para la aplicación Feria Andina en producción.
-- Pensado para ejecutarse con un superusuario (o el owner del esquema) UNA sola vez
-- después de aplicar 0001_init.sql. No se corre en el flujo de migraciones automáticas
-- porque crea un rol a nivel clúster.
--
-- Uso:
--   psql "$ADMIN_DATABASE_URL" -v app_password="'cambiar-en-deploy'" \
--        -f api/migrations/0002_rol_app.sql
--
-- La app debe conectarse con PGUSER=feria_andina_app y esta contraseña.
-- El usuario que corre las migraciones (DDL) sigue siendo distinto.

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'feria_andina_app') THEN
    EXECUTE format('CREATE ROLE feria_andina_app LOGIN PASSWORD %L', :'app_password');
  END IF;
END
$$;

-- Permiso de conexión a la base y uso del esquema public.
GRANT CONNECT ON DATABASE CURRENT_DATABASE TO feria_andina_app;
GRANT USAGE  ON SCHEMA public              TO feria_andina_app;

-- Lectura de catálogo.
GRANT SELECT ON cooperativas TO feria_andina_app;
GRANT SELECT ON productos    TO feria_andina_app;

-- Descuento de stock en el flujo de pedido.
GRANT UPDATE (stock) ON productos TO feria_andina_app;

-- Alta y lectura de pedidos / líneas.
GRANT SELECT, INSERT ON pedidos       TO feria_andina_app;
GRANT SELECT, INSERT ON pedido_lineas TO feria_andina_app;

-- SERIAL depende de secuencias; USAGE basta para nextval().
GRANT USAGE ON ALL SEQUENCES IN SCHEMA public TO feria_andina_app;

-- Explícitamente NO se otorgan: DELETE, TRUNCATE, CREATE, ni permisos sobre
-- tablas futuras (sin ALTER DEFAULT PRIVILEGES). Cualquier tabla nueva deberá
-- recibir GRANT individual en su migración correspondiente.
