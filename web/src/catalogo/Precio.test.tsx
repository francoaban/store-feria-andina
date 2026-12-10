import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { Precio } from './Precio';

function textoDe(valor: number) {
  // Intl separa el símbolo con un espacio duro; se normaliza para comparar.
  return renderToStaticMarkup(<Precio valor={valor} />).replace(/ /g, ' ');
}

describe('Precio', () => {
  it('formatea en pesos argentinos', () => {
    expect(textoDe(45000)).toBe('<span>$ 45.000,00</span>');
  });

  it('muestra los centavos', () => {
    expect(textoDe(28.02)).toBe('<span>$ 28,02</span>');
  });

  it('muestra cero', () => {
    expect(textoDe(0)).toBe('<span>$ 0,00</span>');
  });
});
