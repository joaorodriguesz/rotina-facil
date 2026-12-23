// Só do harness de T-060 (NUNCA entra no pacote publicado): a etapa sintética v1 -> v2 e a falha escolhida pelo teste
// em `localStorage['rf-harness-fault']`.
import type { MigrationStep } from '../../../src/persistence/migration';
import type { DataDb } from '../../../src/persistence/db';
import { err, ok } from '../../../src/domain/result';
import { SYNTHETIC_MIGRATIONS } from '../../fixtures/synthetic-migration';

const fault = (): string | null => localStorage.getItem('rf-harness-fault');

const step: MigrationStep = (db, tx) => {
  SYNTHETIC_MIGRATIONS.get(1)!(db, tx);
  const chosen = fault();
  if (chosen === 'throw') throw new Error('rf-harness: falha injetada');
  if (chosen === 'abort') tx.abort();
  if (chosen === 'hang') {
    // a transação de upgrade fica viva, já com gravações pendentes, até o processo morrer
    (window as unknown as { rfUpgrading: boolean }).rfUpgrading = true;
    const spin = (): void => void (tx.objectStore('kv').get('meta').onsuccess = spin);
    spin();
  }
};

export const HARNESS_MIGRATIONS: ReadonlyMap<number, MigrationStep> = new Map([[1, step]]);

/** Verificação do esquema fictício: toda tarefa tem `label`. */
export function harnessVerify(db: DataDb) {
  if (fault() === 'verify-hang') {
    (window as unknown as { rfVerifying: boolean }).rfVerifying = true;
    return new Promise<never>(() => undefined);
  }
  return new Promise<ReturnType<typeof ok<null>> | ReturnType<typeof err<{ code: 'INCONSISTENT_RECORD' }>>>((resolve) => {
    const request = db.idb.transaction('tasks').objectStore('tasks').getAll();
    request.onsuccess = () => {
      const all = request.result as { label?: unknown }[];
      const good = fault() !== 'verify-fail' && all.every((task) => typeof task.label === 'string');
      resolve(good ? ok(null) : err({ code: 'INCONSISTENT_RECORD' }));
    };
  });
}
