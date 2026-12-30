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
import type { RequestAutenticado } from '../autenticacion/autenticacion.dominio.ts';
import { redondearMonto } from './descuentos.ts';
import { calcularEnvio } from './envio.ts';

const COMPRADOR_DE_PRUEBA_ID = 77;

/** Limitador no-op: los tests no contestan peticiones por IP. */
const sinLimitar: DependenciasApp['limitador'] = (_pedido, _respuesta, siguiente) => siguiente();

/** Carga una sesión de comprador sin pegarle a la base: usada por los tests HTTP. */
const sesionDeComprador: DependenciasApp['cargarSesion'] = (pedido, _respuesta, siguiente) => {
  (pedido as RequestAutenticado).usuario = {
    id: COMPRADOR_DE_PRUEBA_ID,
    nombre: 'Compradora de prueba',
    email: 'compradora@test.local',
    rol: 'comprador',
    cooperativaId: null,
  };
  siguiente();
};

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

  const crearPedido: DependenciasPedidos['crearPedido'] = async ({ cooperativaId, compradorId, items }) => {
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

    const subtotal = redondearMonto(lineas.reduce((acc, linea) => acc + linea.total, 0));
    const envio = calcularEnvio(subtotal);
    const total = redondearMonto(subtotal + envio.costo);
    return {
      id: siguienteIdPedido++,
      cooperativaId,
      compradorId,
      lineas,
      subtotal,
      costoEnvio: envio.costo,
      total,
    };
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

describe('POST /pedidos · autorización', () => {
  it('401 sin sesión', async () => {
    const sinSesion: DependenciasApp['cargarSesion'] = (_pedido, _respuesta, siguiente) => siguiente();
    const base = crearBaseDePrueba();
    base.sembrar([{ id: 1, precio: 100, stock: 10 }]);
    const cliente = request(
      crearApp({ limitador: sinLimitar, cargarSesion: sinSesion, crearPedido: base.crearPedido }),
    );
    const respuesta = await cliente
      .post('/pedidos')
      .send({ cooperativaId: 1, items: [{ productoId: 1, cantidad: 1 }] });
    assert.equal(respuesta.status, 401);
    const cuerpo = respuesta.body as CuerpoError;
    assert.equal(cuerpo.error.codigo, 'NO_AUTENTICADO');
  });

  it('403 si la sesión es de rol cooperativa (no puede comprar como comprador)', async () => {
    const sesionCoop: DependenciasApp['cargarSesion'] = (pedido, _respuesta, siguiente) => {
      (pedido as RequestAutenticado).usuario = {
        id: 1,
        nombre: 'Coop A',
        email: 'coop@test.local',
        rol: 'cooperativa',
        cooperativaId: 1,
      };
      siguiente();
    };
    const base = crearBaseDePrueba();
    base.sembrar([{ id: 1, precio: 100, stock: 10 }]);
    const cliente = request(
      crearApp({ limitador: sinLimitar, cargarSesion: sesionCoop, crearPedido: base.crearPedido }),
    );
    const respuesta = await cliente
      .post('/pedidos')
      .send({ cooperativaId: 1, items: [{ productoId: 1, cantidad: 1 }] });
    assert.equal(respuesta.status, 403);
    const cuerpo = respuesta.body as CuerpoError;
    assert.equal(cuerpo.error.codigo, 'PERMISOS_INSUFICIENTES');
  });
});

describe('POST /pedidos', () => {
  const base = crearBaseDePrueba();
  const cliente = request(
    crearApp({
      limitador: sinLimitar,
      cargarSesion: sesionDeComprador,
      crearPedido: base.crearPedido,
    }),
  );

  beforeEach(() => {
    base.sembrar([
      { id: 1, precio: 1000, stock: 5 },
      { id: 2, precio: 500, stock: 20 },
      { id: 3, precio: 0,    stock: 10 }, // producto con precio 0 (regalo / promo)
    ]);
  });

  it('201 persiste el compradorId tomado de la sesión', async () => {
    const respuesta = await cliente
      .post('/pedidos')
      .send({ cooperativaId: 1, items: [{ productoId: 2, cantidad: 1 }] });

    assert.equal(respuesta.status, 201);
    const cuerpo = respuesta.body as Pedido;
    assert.equal(cuerpo.compradorId, COMPRADOR_DE_PRUEBA_ID);
  });

  it('201 con envío gratis cuando el subtotal es 0 (producto con precio 0)', async () => {
    const respuesta = await cliente
      .post('/pedidos')
      .send({ cooperativaId: 1, items: [{ productoId: 3, cantidad: 1 }] });

    assert.equal(respuesta.status, 201);
    const cuerpo = respuesta.body as Pedido;
    assert.equal(cuerpo.subtotal, 0);
    assert.equal(cuerpo.costoEnvio, 0, 'subtotal 0 no paga envío');
    assert.equal(cuerpo.total, 0);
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
    assert.equal(linea.montoDescuento, 250);
    assert.equal(linea.total, 4750);
    assert.equal(linea.porcentaje, 5);
    assert.equal(cuerpo.subtotal, 4750);
    assert.equal(cuerpo.costoEnvio, 5000, 'subtotal < $50.000 paga envío');
    assert.equal(cuerpo.total, 9750);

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
