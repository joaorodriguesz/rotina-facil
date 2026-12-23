// Migração v1 -> v2 SINTÉTICA (T-059, T-060): esquema v2 fictício, com uma mudança real de campo (`tasks[].title`
// vira `tasks[].label`). Não faz parte do app: a versão do banco publicada continua 1.
import type { MigrationStep } from '../../src/persistence/migration';

export const SYNTHETIC_TARGET = 2;

const renameTaskTitle: MigrationStep = (_db, tx) => {
  const request = tx.objectStore('tasks').openCursor();
  request.onsuccess = () => {
    const cursor = request.result;
    if (cursor === null) return;
    const { title, ...rest } = cursor.value as { title: string };
    cursor.update({ ...rest, label: title });
    cursor.continue();
  };
};

export const SYNTHETIC_MIGRATIONS: ReadonlyMap<number, MigrationStep> = new Map([[1, renameTaskTitle]]);
