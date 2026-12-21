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
