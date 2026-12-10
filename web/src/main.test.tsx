// @vitest-environment jsdom
import { act } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

beforeEach(() => {
  vi.resetModules();
  document.body.innerHTML = '';
});

afterEach(() => {
  document.body.innerHTML = '';
});

describe('main', () => {
  it('monta la tienda dentro de #root', async () => {
    document.body.innerHTML = '<div id="root"></div>';

    await act(async () => {
      await import('./main');
    });

    expect(document.querySelector('#root h1')?.textContent).toContain('Artesanías y sabores');
  });

  it('no falla si la página no tiene #root', async () => {
    await expect(import('./main')).resolves.toBeDefined();
    expect(document.body.innerHTML).toBe('');
  });
});
