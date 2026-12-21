// Repositório de `kv/usage` (T-018; RF-23 parte 1, RN-35, RN-70, SEC-30). Só incremento local: nada sai do aparelho, sem rede,
// sem telemetria e sem texto de frase. Semanas aceitas e ajustes por semana vêm de `weeks` (DATA_MODEL), não de contador.
import { USAGE_MAX } from '../../domain/model/settings';
import type { Usage } from '../../domain/model/types';
import type { DataError } from '../../domain/model/data-error';
import { err } from '../../domain/result';
import type { Result } from '../../domain/result';
import { runTransaction } from '../db';
import { STORE } from '../storage-keys';
import type { DataDb } from '../db';

export function getUsage(db: DataDb): Promise<Result<Usage, DataError>> {
  return runTransaction(db, [], 'readonly', (tx) => tx.usage());
}

/**
 * Marcador de uma frase interpretada (RN-35c): conta +1 em `phrasesTotal` e, se entendida, +1 em `phrasesUnderstood`,
 * na mesma transação. No limite (1.000.000.000) recusa com `LIMIT_REACHED` e nada muda.
 */
export function recordPhrase(db: DataDb, understood: boolean): Promise<Result<Usage, DataError>> {
  return runTransaction(db, [], 'readwrite', async (tx) => {
    const current = await tx.usage();
    if (!current.ok) return current;
    if (current.value.phrasesTotal >= USAGE_MAX) return err({ code: 'LIMIT_REACHED', store: STORE.kv, details: { max: USAGE_MAX } });
    return tx.putUsage({
      phrasesTotal: current.value.phrasesTotal + 1,
      phrasesUnderstood: current.value.phrasesUnderstood + (understood ? 1 : 0),
    });
  });
}
