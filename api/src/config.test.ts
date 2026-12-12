import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { leerConfiguracion } from './config.ts';

describe('leerConfiguracion', () => {
  it('usa el puerto 3000 si no se define PUERTO', () => {
    assert.deepEqual(leerConfiguracion({}), { puerto: 3000, esProduccion: false });
  });

  it('lee PUERTO y NODE_ENV', () => {
    assert.deepEqual(leerConfiguracion({ PUERTO: '8080', NODE_ENV: 'production' }), {
      puerto: 8080,
      esProduccion: true,
    });
  });

  for (const invalido of ['abc', '0', '70000', '30.5', '']) {
    it(`rechaza PUERTO="${invalido}"`, () => {
      assert.throws(() => leerConfiguracion({ PUERTO: invalido }), /PUERTO inválido/);
    });
  }
});
