// Estado do armazenamento deste aparelho (T-044; RF-18, RN-75, RN-76, SEC-32): quem grava, falta de espaço e o pedido de
// armazenamento persistente. Só memória, mais o resultado do pedido em `kv/device` (fora da exportação).
// Reuso: migração (T-059) e importação (T-061) só começam depois de `claimWriterRole()` devolver `true`.
import type { DataError } from '../domain/model/data-error';
import type { PersistResult } from '../domain/model/types';
import { ok } from '../domain/result';
import type { Result } from '../domain/result';
import { listenChannel, type ChannelLike } from '../persistence/channel';
import { runTransaction, type DataDb, type DbHooks } from '../persistence/db';
import { STORAGE_KEYS, STORE } from '../persistence/storage-keys';
import { setStartup } from './startup';
import { claimWriter, type WriterChannel } from '../platform/single-writer';
import { persistRequest } from '../platform/storage-persist';

export interface StorageStatus {
  /** Outra aba ou janela já grava: esta só lê até ser recarregada. */
  readonly readOnly: boolean;
  /** A última gravação falhou por falta de espaço: nada foi gravado nem apagado. */
  readonly full: boolean;
  /** Aba somente leitura: a escritora avisou que os dados mudaram (T-057, M5). */
  readonly stale?: boolean;
  /** O app foi atualizado e esta aba ficou na versão antiga: não grava mais (T-066). */
  readonly updated?: boolean;
}

let status: StorageStatus = { readOnly: false, full: false };
const listeners = new Set<(next: StorageStatus) => void>();

export const getStorageStatus = (): StorageStatus => status;

export function subscribeStorageStatus(listener: (next: StorageStatus) => void): () => void {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}

function update(patch: Partial<StorageStatus>): void {
  const next = { ...status, ...patch };
  if (next.readOnly === status.readOnly && next.full === status.full && next.stale === status.stale && next.updated === status.updated) return;
  status = next;
  listeners.forEach((listener) => listener(status));
}

let role: Promise<boolean> | null = null;

/** Pede o papel de escritora uma vez por página; chamadas seguintes devolvem a mesma resposta. */
export function claimWriterRole(): Promise<boolean> {
  role ??= claimWriter({
    lockName: STORAGE_KEYS.writerLockName,
    locks: globalThis.navigator?.locks,
    openChannel: typeof BroadcastChannel === 'function' ? () => new BroadcastChannel(STORAGE_KEYS.channelName) as WriterChannel : undefined,
  }).then((writer) => {
    if (status.updated) return false;
    update({ readOnly: !writer });
    if (!writer) listenForChanges();
    return writer;
  });
  return role;
}

/** Versão antiga na tela depois da troca (T-066): nada mais é gravado, nem por importar ou apagar. */
export function retireForUpdate(): void {
  role = Promise.resolve(false);
  update({ readOnly: true, updated: true });
}

function listenForChanges(): void {
  if (typeof BroadcastChannel !== 'function') return;
  listenChannel(new BroadcastChannel(STORAGE_KEYS.channelName) as ChannelLike, (action, { type }) => {
    // "apagar tudo" em outra aba (T-061): esta deixa de mostrar os dados
    if (action === 'closeConnection') setStartup({ kind: 'elsewhere', erased: false });
    else if (type === 'data-erased') setStartup({ kind: 'elsewhere', erased: true });
    else update({ stale: true });
  });
}

/** Resultado do último pedido de armazenamento persistente (tela 18, T-045); `null` = ainda não pedido. */
export async function loadPersistResult(db: DataDb): Promise<Result<PersistResult | null, DataError>> {
  const device = await runTransaction(db, [], 'readonly', (tx) => tx.device());
  return device.ok ? ok(device.value.persist ?? null) : device;
}

let asked = false;

/**
 * SEC-32: só depois de uso real, isto é, com algum compromisso ou atividade gravados pela pessoa (abrir o app e os tipos
 * iniciais não contam). No máximo uma vez por página; já concedido, não pede de novo. Melhor esforço.
 */
async function askPersistence(db: DataDb): Promise<void> {
  const request = persistRequest();
  if (asked || request === null) return;
  const items = await runTransaction(db, [STORE.fixed, STORE.activities], 'readonly', async (tx) => {
    const fixed = await tx.count(STORE.fixed);
    if (!fixed.ok) return fixed;
    const activities = await tx.count(STORE.activities);
    return activities.ok ? ok(fixed.value + activities.value) : activities;
  });
  if (!items.ok || items.value === 0 || asked) return;
  asked = true;
  const known = await loadPersistResult(db);
  if (!known.ok || known.value === 'granted') return;
  const persist: PersistResult = (await request()) ? 'granted' : 'denied';
  await runTransaction(db, [], 'readwrite', async (tx) => {
    const device = await tx.device();
    return device.ok ? tx.putDevice({ ...device.value, persist }) : device;
  });
}

/** Ganchos da conexão do app: aba somente leitura não grava; cada gravação atualiza o estado. */
export const STORAGE_HOOKS: DbHooks = {
  canWrite: () => !status.readOnly,
  afterWrite: (db, error) => {
    if (error?.code === 'STORAGE_FULL') return update({ full: true });
    if (error !== null) return;
    update({ full: false });
    void askPersistence(db).catch(() => undefined); // nunca atrapalha quem gravou
  },
};
