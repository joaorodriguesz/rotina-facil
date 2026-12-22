import { describe, expect, it } from 'vitest';
import { DEFAULT_ROUTE, parseRoute, ROUTES } from '../../src/ui/routes';

describe('rota por hash (T-030)', () => {
  it('reconhece cada destino da barra inferior', () => {
    for (const route of ROUTES) expect(parseRoute(`#/${route}`)).toBe(route);
  });

  it.each(['', '#', '#/', '#/SEMANA', '#/mais/extra', '#/__proto__', '#/<img>'])('hash desconhecido %j cai na semana', (hash) => {
    expect(parseRoute(hash)).toBe(DEFAULT_ROUTE);
  });
});
