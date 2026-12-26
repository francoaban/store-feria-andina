import assert from 'node:assert/strict';
import { beforeEach, describe, it } from 'node:test';
import request from 'supertest';
import { crearApp, type DependenciasApp } from '../app.ts';
import type { CuerpoError } from '../errores.ts';
import {
  armarLinea,
  SinStock,
  type DependenciasPedidos,
  type Pedido,
} from './pedidos.dominio.ts';

/** Limitador no-op: los tests no contestan peticiones por IP. */
const sinLimitar: DependenciasApp['limitador'] = (_pedido, _respuesta, siguiente) => siguiente();

interface FilaProductoDePrueba {
  id: number;
  precio: number;
  stock: number;
}

/**
 * Base de prueba en memoria que imita las reglas de la tabla productos:
 * stock no puede quedar negativo y una línea sin stock aborta el pedido
 * completo (ninguna otra línea descuenta). No usa la BD real.
 */
function crearBaseDePrueba() {
  const productos = new Map<number, FilaProductoDePrueba>();
  let siguienteIdPedido = 1;

  const crearPedido: DependenciasPedidos['crearPedido'] = async ({ cooperativaId, items }) => {
    // Validar todo antes de mutar: así se cumple la invariante "todo o nada".
    for (const item of items) {
      const fila = productos.get(item.productoId);
      const disponible = fila?.stock ?? 0;
      if (!fila || disponible < item.cantidad) {
        throw new SinStock(item.productoId, disponible, item.cantidad);
      }
    }

    const lineas = items.map((item) => {
      const fila = productos.get(item.productoId);
      if (!fila) throw new SinStock(item.productoId, 0, item.cantidad);
      fila.stock -= item.cantidad;
      return armarLinea(item, fila.precio);
    });

    const total = lineas.reduce((acc, linea) => acc + linea.total, 0);
    return { id: siguienteIdPedido++, cooperativaId, lineas, total };
  };

  return {
    sembrar(filas: FilaProductoDePrueba[]) {
      productos.clear();
      for (const fila of filas) productos.set(fila.id, { ...fila });
    },
    stockDe(productoId: number) {
      return productos.get(productoId)?.stock ?? 0;
    },
    crearPedido,
  };
}

describe('POST /pedidos', () => {
  const base = crearBaseDePrueba();
  const cliente = request(
    crearApp({ limitador: sinLimitar, crearPedido: base.crearPedido }),
  );

  beforeEach(() => {
    base.sembrar([
      { id: 1, precio: 1000, stock: 5 },
      { id: 2, precio: 500, stock: 20 },
    ]);
  });

  it('201 con el pedido creado para un cuerpo válido y descuenta stock', async () => {
    const respuesta = await cliente
      .post('/pedidos')
      .send({ cooperativaId: 1, items: [{ productoId: 2, cantidad: 10 }] });

    assert.equal(respuesta.status, 201);
    const cuerpo = respuesta.body as Pedido;
    assert.equal(cuerpo.cooperativaId, 1);
    assert.equal(cuerpo.lineas.length, 1);

    const [linea] = cuerpo.lineas;
    assert.equal(linea.productoId, 2);
    assert.equal(linea.cantidad, 10);
    assert.equal(linea.precioUnitario, 500);
    assert.equal(linea.subtotal, 5000);
    assert.equal(linea.montoDescuento, 500);
    assert.equal(linea.total, 4500);
    assert.equal(linea.porcentaje, 10);
    assert.equal(cuerpo.total, 4500);

    assert.equal(base.stockDe(2), 10, 'el stock se descuenta con el pedido confirmado');
  });

  it('400 cuando el cuerpo no cumple el contrato', async () => {
    const respuesta = await cliente
      .post('/pedidos')
      .send({ cooperativaId: 1, items: [{ productoId: 1, cantidad: 0 }] });

    assert.equal(respuesta.status, 400);
    const cuerpo = respuesta.body as CuerpoError;
    assert.equal(cuerpo.error.codigo, 'PEDIDO_INVALIDO');
    assert.match(cuerpo.error.mensaje, /cantidad/);
    assert.equal(base.stockDe(1), 5, 'un cuerpo inválido no toca el stock');
  });

  it('409 cuando no alcanza el stock y no descuenta ninguna línea', async () => {
    const respuesta = await cliente
      .post('/pedidos')
      .send({
        cooperativaId: 1,
        items: [
          { productoId: 2, cantidad: 3 }, // alcanzaría solo
          { productoId: 1, cantidad: 6 }, // pero esta no (solo hay 5)
        ],
      });

    assert.equal(respuesta.status, 409);
    const cuerpo = respuesta.body as CuerpoError;
    assert.equal(cuerpo.error.codigo, 'SIN_STOCK');
    assert.match(cuerpo.error.mensaje, /producto 1/);

    assert.equal(base.stockDe(1), 5, 'ninguna línea descuenta cuando una falla');
    assert.equal(base.stockDe(2), 20, 'ninguna línea descuenta cuando una falla');
  });
});
