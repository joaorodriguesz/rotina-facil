import { describe, expect, it, vi } from 'vitest';
import { createStore } from '../../src/app/store';
import type { UseCase } from '../../src/app/use-case';

// Caso de uso de exemplo só para os testes: soma `n` ao contador. Conta 1 ajuste (como "mover").
interface Counter {
  readonly value: number;
}

function setValue(target: number, adjustDelta: number, fail = false): UseCase<Counter> {
  return {
    name: 'set-value',
    adjustDelta,
    run: () => {
      if (fail) throw new Error('falha de gravação');
      return { value: target };
    },
    inverse: (before) => setValue(before.value, 0 - adjustDelta),
  };
}

describe('RF-17: forma do caso de uso (T-016)', () => {
  it('RF-17: run aplica a ação e devolve o novo estado na store', async () => {
    const store = createStore<Counter>({ value: 1 });
    await store.execute(setValue(5, 1));
    expect(store.getState()).toEqual({ value: 5 });
  });

  it('RF-17: executar o inverso restaura o estado anterior em um passo', async () => {
    const store = createStore<Counter>({ value: 1 });
    const { inverse } = await store.execute(setValue(5, 1));
    expect(store.getState().value).toBe(5);
    await store.execute(inverse);
    expect(store.getState()).toEqual({ value: 1 });
  });

  it('RF-17: o inverso do inverso refaz a ação original', async () => {
    const store = createStore<Counter>({ value: 1 });
    const first = await store.execute(setValue(5, 1));
    const second = await store.execute(first.inverse);
    await store.execute(second.inverse);
    expect(store.getState().value).toBe(5);
  });

  it('D-25: adjustDelta da ação é devolvido e o do inverso é o oposto (desfazer desconta)', async () => {
    const store = createStore<Counter>({ value: 1 });
    const done = await store.execute(setValue(5, 1));
    expect(done.adjustDelta).toBe(1);
    expect(done.inverse.adjustDelta).toBe(-1);
    const undone = await store.execute(done.inverse);
    expect(undone.adjustDelta).toBe(-1);
  });

  it('D-25: ação sem ajuste (travar, propor) tem adjustDelta 0 e o inverso também', async () => {
    const store = createStore<Counter>({ value: 1 });
    const done = await store.execute(setValue(2, 0));
    expect(done.adjustDelta).toBe(0);
    expect(Object.is(done.inverse.adjustDelta, 0)).toBe(true); // sem -0
  });

  it('RF-17: run que lança não muda o estado nem avisa ouvintes, e propaga o erro', async () => {
    const store = createStore<Counter>({ value: 1 });
    const listener = vi.fn();
    store.subscribe(listener);
    await expect(store.execute(setValue(9, 1, true))).rejects.toThrow('falha de gravação');
    expect(store.getState()).toEqual({ value: 1 });
    expect(listener).not.toHaveBeenCalled();
  });
});

describe('store: assinatura e marca editing (NFR-19)', () => {
  it('NFR-19: editing começa desligada e liga e desliga por setEditing', () => {
    const store = createStore<Counter>({ value: 0 });
    expect(store.isEditing()).toBe(false);
    store.setEditing(true);
    expect(store.isEditing()).toBe(true);
    store.setEditing(false);
    expect(store.isEditing()).toBe(false);
  });

  it('NFR-19: ouvinte recebe o estado e a marca ao mudar editing; repetir o mesmo valor não avisa', () => {
    const store = createStore<Counter>({ value: 0 });
    const listener = vi.fn();
    store.subscribe(listener);
    store.setEditing(true);
    store.setEditing(true);
    expect(listener).toHaveBeenCalledTimes(1);
    expect(listener).toHaveBeenCalledWith({ value: 0 }, true);
  });

  it('assinatura: ouvinte é avisado a cada caso de uso, com o novo estado', async () => {
    const store = createStore<Counter>({ value: 0 });
    const listener = vi.fn();
    store.subscribe(listener);
    await store.execute(setValue(3, 1));
    expect(listener).toHaveBeenCalledTimes(1);
    expect(listener).toHaveBeenCalledWith({ value: 3 }, false);
  });

  it('assinatura: cancelar para de avisar só aquele ouvinte, e cancelar duas vezes é inofensivo', async () => {
    const store = createStore<Counter>({ value: 0 });
    const a = vi.fn();
    const b = vi.fn();
    const cancelA = store.subscribe(a);
    store.subscribe(b);
    cancelA();
    cancelA();
    await store.execute(setValue(1, 1));
    store.setEditing(true);
    expect(a).not.toHaveBeenCalled();
    expect(b).toHaveBeenCalledTimes(2);
  });

  it('assinatura: não chama o ouvinte ao assinar; ouvinte cancelado durante o aviso não é chamado', async () => {
    const store = createStore<Counter>({ value: 0 });
    const late = vi.fn();
    const cancelLate = { fn: () => {} };
    store.subscribe(() => cancelLate.fn());
    cancelLate.fn = store.subscribe(late);
    expect(late).not.toHaveBeenCalled();
    await store.execute(setValue(1, 0));
    expect(late).not.toHaveBeenCalled();
  });
});

// Soma `n` ao valor atual, com atraso opcional (simula gravação assíncrona).
function add(n: number, delayMs = 0, log: string[] = []): UseCase<Counter> {
  return {
    name: 'add',
    adjustDelta: 1,
    run: async (state) => {
      log.push(`start+${n}`);
      if (delayMs > 0) await new Promise((r) => setTimeout(r, delayMs));
      return { value: state.value + n };
    },
    inverse: (before) => setValue(before.value, -1),
  };
}

describe('store: serialização de execute (G1)', () => {
  it('RF-17: +1 lento e +10 rápido simultâneos terminam em 11, na ordem, com inversos corretos', async () => {
    const store = createStore<Counter>({ value: 0 });
    const log: string[] = [];
    const a = store.execute(add(1, 20, log));
    const b = store.execute(add(10, 5, log));
    const [ra, rb] = await Promise.all([a, b]);
    expect(store.getState()).toEqual({ value: 11 });
    expect(log).toEqual(['start+1', 'start+10']);
    await store.execute(rb.inverse);
    expect(store.getState()).toEqual({ value: 1 });
    await store.execute(ra.inverse);
    expect(store.getState()).toEqual({ value: 0 });
  });

  it('RF-17: execução que falha não trava a fila nem muda o estado', async () => {
    const store = createStore<Counter>({ value: 0 });
    const bad: UseCase<Counter> = { ...add(1), run: () => Promise.reject(new Error('rejeitou')) };
    const a = store.execute(add(1, 10));
    const b = store.execute(bad);
    const c = store.execute(add(10));
    await expect(b).rejects.toThrow('rejeitou');
    await Promise.all([a, c]);
    expect(store.getState()).toEqual({ value: 11 });
  });

  it('RF-17: inverse que lança faz execute rejeitar sem mudar o estado nem avisar', async () => {
    const store = createStore<Counter>({ value: 1 });
    const listener = vi.fn();
    store.subscribe(listener);
    const bad: UseCase<Counter> = {
      ...add(5),
      inverse: () => {
        throw new Error('sem inverso');
      },
    };
    await expect(store.execute(bad)).rejects.toThrow('sem inverso');
    expect(store.getState()).toEqual({ value: 1 });
    expect(listener).not.toHaveBeenCalled();
    await store.execute(add(2));
    expect(store.getState()).toEqual({ value: 3 });
  });

  it('RF-17: run assíncrono que rejeita não muda o estado nem avisa ouvintes', async () => {
    const store = createStore<Counter>({ value: 1 });
    const listener = vi.fn();
    store.subscribe(listener);
    const bad: UseCase<Counter> = { ...add(5), run: async () => Promise.reject(new Error('gravação falhou')) };
    await expect(store.execute(bad)).rejects.toThrow('gravação falhou');
    expect(store.getState()).toEqual({ value: 1 });
    expect(listener).not.toHaveBeenCalled();
  });

  it('run que devolve undefined (erro só de tipo) é gravado como está: só o TypeScript protege (M3)', async () => {
    const store = createStore<Counter>({ value: 1 });
    const bad = { ...add(1), run: () => undefined } as unknown as UseCase<Counter>;
    await store.execute(bad);
    expect(store.getState()).toBeUndefined();
  });
});

describe('store: ouvintes isolados e reentrância (G2)', () => {
  it('ouvinte que lança não faz execute rejeitar, devolve o inverso e avisa os seguintes', async () => {
    const onListenerError = vi.fn();
    const store = createStore<Counter>({ value: 0 }, { onListenerError });
    const boom = new Error('erro de interface');
    store.subscribe(() => {
      throw boom;
    });
    const after = vi.fn();
    store.subscribe(after);
    const done = await store.execute(setValue(4, 1));
    expect(store.getState()).toEqual({ value: 4 });
    expect(done.inverse.adjustDelta).toBe(-1);
    expect(after).toHaveBeenCalledWith({ value: 4 }, false);
    expect(onListenerError).toHaveBeenCalledWith(boom);
  });

  it('ouvinte que lança em setEditing não propaga, e o gancho que lança também não quebra a store', () => {
    const store = createStore<Counter>(
      { value: 0 },
      {
        onListenerError: () => {
          throw new Error('gancho');
        },
      },
    );
    store.subscribe(() => {
      throw new Error('ouvinte');
    });
    const after = vi.fn();
    store.subscribe(after);
    expect(() => store.setEditing(true)).not.toThrow();
    expect(after).toHaveBeenCalledWith({ value: 0 }, true);
  });

  it('reentrância: ouvinte que muda editing no aviso; os seguintes recebem sempre o estado mais recente', () => {
    const store = createStore<Counter>({ value: 0 });
    const seen: boolean[] = [];
    store.subscribe(() => {
      if (!store.isEditing()) store.setEditing(true);
    });
    store.subscribe((_s, e) => seen.push(e));
    store.setEditing(true);
    expect(seen.length).toBeGreaterThan(0);
    expect(seen.every((e) => e)).toBe(true);
  });

  it('reentrância: ouvinte que chama execute no aviso enfileira e não perde a ordem', async () => {
    const store = createStore<Counter>({ value: 0 });
    let fired = false;
    const values: number[] = [];
    store.subscribe((s) => {
      values.push(s.value);
      if (!fired) {
        fired = true;
        void store.execute(add(10));
      }
    });
    await store.execute(add(1));
    await store.execute(add(0));
    expect(values).toEqual([1, 11, 11]);
    expect(store.getState()).toEqual({ value: 11 });
  });
});
