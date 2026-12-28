import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { leerConfiguracion } from './config.ts';

describe('leerConfiguracion', () => {
  it('usa los valores por defecto si el entorno está vacío', () => {
    assert.deepEqual(leerConfiguracion({}), {
      puerto: 3000,
      esProduccion: false,
      tokenAdmin: null,
      claveCifradoSeguimiento: null,
      confiarEnProxy: false,
      pgSsl: false,
    });
  });

  it('lee PUERTO y NODE_ENV', () => {
    assert.deepEqual(leerConfiguracion({ PUERTO: '8080', NODE_ENV: 'production' }), {
      puerto: 8080,
      esProduccion: true,
      tokenAdmin: null,
      claveCifradoSeguimiento: null,
      confiarEnProxy: false,
      pgSsl: false,
    });
  });

  for (const invalido of ['abc', '0', '70000', '30.5', '']) {
    it(`rechaza PUERTO="${invalido}"`, () => {
      assert.throws(() => leerConfiguracion({ PUERTO: invalido }), /PUERTO inválido/);
    });
  }

  it('lee CONFIAR_EN_PROXY como número de saltos', () => {
    assert.equal(leerConfiguracion({ CONFIAR_EN_PROXY: '1' }).confiarEnProxy, 1);
  });

  it('lee CONFIAR_EN_PROXY como string de IPs', () => {
    assert.equal(leerConfiguracion({ CONFIAR_EN_PROXY: 'loopback' }).confiarEnProxy, 'loopback');
  });

  it('acepta PG_SSL=require y PG_SSL=verify-full', () => {
    assert.deepEqual(leerConfiguracion({ PG_SSL: 'require' }).pgSsl, { rejectUnauthorized: false });
    assert.deepEqual(leerConfiguracion({ PG_SSL: 'verify-full' }).pgSsl, { rejectUnauthorized: true });
  });

  it('rechaza PG_SSL con valores desconocidos', () => {
    assert.throws(() => leerConfiguracion({ PG_SSL: 'quizas' }), /PG_SSL inválido/);
  });

  it('valida el token administrativo y la clave AES-256-GCM', () => {
    const clave = Buffer.alloc(32, 7).toString('base64');
    const configuracion = leerConfiguracion({
      ADMIN_TOKEN: 'a'.repeat(32),
      TRACKING_TOKEN_KEY: clave,
    });

    assert.equal(configuracion.tokenAdmin, 'a'.repeat(32));
    assert.deepEqual(configuracion.claveCifradoSeguimiento, Buffer.alloc(32, 7));
    assert.throws(() => leerConfiguracion({ ADMIN_TOKEN: 'corto' }), /ADMIN_TOKEN/);
    assert.throws(() => leerConfiguracion({ TRACKING_TOKEN_KEY: 'no-base64' }), /TRACKING_TOKEN_KEY/);
  });
});
