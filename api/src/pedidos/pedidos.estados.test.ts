import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { esTransicionValida, type EstadoPedido } from './pedidos.repositorio.ts';

describe('transiciones de estado de pedido', () => {
  const casos: Array<[EstadoPedido, EstadoPedido, boolean]> = [
    ['recibido', 'preparado', true],
    ['recibido', 'entregado', false],
    ['preparado', 'entregado', true],
    ['preparado', 'recibido', false],
    ['entregado', 'cancelado', false],
    ['cancelado', 'preparado', false],
  ];

  for (const [actual, siguiente, esperada] of casos) {
    it(`${actual} → ${siguiente}: ${esperada ? 'permitida' : 'rechazada'}`, () => {
      assert.equal(esTransicionValida(actual, siguiente), esperada);
    });
  }
});
