// T-066: procura de versão nova ao voltar ao primeiro plano (relógio injetado) e a decisão de recarregar ou não.
import { describe, expect, it, vi } from 'vitest';
import { claimWriterRole, getStorageStatus } from '../../src/app/storage-status';
import { markUnsaved, requestUpdate, versionSwitched } from '../../src/app/update';
import { checkOnReturn } from '../../src/pwa/register';

describe('checkOnReturn', () => {
  it('procura só ao ficar visível e no máximo 1 vez por hora', () => {
    let time = 0;
    let visible: () => void = () => undefined;
    const page = { visibilityState: 'visible' as DocumentVisibilityState, addEventListener: (_: string, fn: unknown) => void (visible = fn as () => void) };
    const update = vi.fn(() => Promise.reject(new Error('sem rede')));
    checkOnReturn(page, { update } as unknown as ServiceWorkerRegistration, () => time);
    time = 59 * 60_000;
    visible();
    expect(update).toHaveBeenCalledTimes(0);
    time = 60 * 60_000;
    page.visibilityState = 'hidden';
    visible();
    expect(update).toHaveBeenCalledTimes(0);
    page.visibilityState = 'visible';
    visible();
    visible();
    expect(update).toHaveBeenCalledTimes(1);
  });
});

describe('versionSwitched', () => {
  // a ordem importa: depois de aposentada, a aba não volta a gravar
  it('recarrega a aba sem nada a perder; com algo sem salvar, ou sem poder recarregar, para de gravar', async () => {
    const reload = vi.fn();
    versionSwitched(true, reload);
    expect(reload).toHaveBeenCalledTimes(1);
    expect(getStorageStatus().readOnly).toBe(false);
    // o recarregamento não aconteceu: o botão repete
    await requestUpdate();
    expect(reload).toHaveBeenCalledTimes(2);

    const saved = markUnsaved();
    versionSwitched(true, reload);
    saved();
    expect(reload).toHaveBeenCalledTimes(2);
    expect(getStorageStatus()).toMatchObject({ readOnly: true, updated: true });
    expect(await claimWriterRole()).toBe(false);
  });
});
