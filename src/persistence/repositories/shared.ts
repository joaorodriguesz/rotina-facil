// Peças comuns dos repositórios de fixos e atividades (T-024; DATA_MODEL I-02, I-07, I-13).
// Funções de nível `Tx`: rodam dentro da transação de quem chama, para que um lote grave tudo numa só transação (RN-75).
import type { DataError, FieldIssueCode } from '../../domain/model/data-error';
import type { Id, Timestamp } from '../../domain/model/types';
import { err, ok } from '../../domain/result';
import type { Result } from '../../domain/result';
import type { Tx } from '../db';
import { STORE } from '../storage-keys';

export const byId = <T extends { readonly id: Id }>(list: readonly T[]): readonly T[] => [...list].sort((a, b) => a.id - b.id);

/** I-02: o tipo precisa existir (`types` entra nos stores da transação). Sem valor do registro no erro, só código e caminho. */
export async function requireType(tx: Tx, typeId: Id, store: string): Promise<Result<true, DataError>> {
  const found = await tx.get(STORE.types, typeId);
  if (!found.ok) return found;
  if (found.value === null) return err({ code: 'INVALID_RECORD', store, issues: [{ code: 'DANGLING_REF', path: 'typeId' }] });
  return ok(true);
}

/** I-07 (RN-73): `count + adding` acima de `max` é `LIMIT_REACHED`; nunca descarta em silêncio. */
export async function requireRoom(tx: Tx, store: 'fixed' | 'activities', adding: number, max: number): Promise<Result<true, DataError>> {
  const count = await tx.count(store);
  if (!count.ok) return count;
  if (count.value + adding > max) return err({ code: 'LIMIT_REACHED', store, details: { count: count.value, adding, max } });
  return ok(true);
}

export function invalid(store: string, code: FieldIssueCode, path: string): DataError {
  return { code: 'INVALID_RECORD', store, issues: [{ code, path }] };
}

/** `updatedAt = max(agora, criação)`: relógio atrasado não viola `createdAt <= updatedAt` (I-13). */
export const stampAfter = (now: Timestamp, createdAt: Timestamp): Timestamp => Math.max(now, createdAt);

export const sameRecord = (a: unknown, b: unknown): boolean => JSON.stringify(a) === JSON.stringify(b);
