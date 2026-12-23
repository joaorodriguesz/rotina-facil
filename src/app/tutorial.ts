// Mini tutorial da primeira abertura (T-096; D-81). A marca fica no localStorage do aparelho.
import { listActivities } from '../persistence/repositories/activities-repository';
import { STORAGE_KEYS } from '../persistence/storage-keys';
import { appDb, loadReviewContext } from './review';

export function markTutorialSeen(): void {
  try {
    localStorage.setItem(STORAGE_KEYS.tutorialSeenKey, '1');
  } catch {
    // armazenamento bloqueado: nada a guardar
  }
}

/**
 * Só na primeira abertura: sem a marca e sem nada cadastrado. Quem já tem itens (usava o app antes do tutorial) não é
 * interrompido e fica marcado. Se não der para ler a marca ou os dados, o tutorial não abre.
 */
export async function needsTutorial(): Promise<boolean> {
  try {
    if (localStorage.getItem(STORAGE_KEYS.tutorialSeenKey) !== null) return false;
    const db = await appDb();
    if (!db.ok) return false;
    const context = await loadReviewContext(db.value);
    const activities = await listActivities(db.value);
    if (!context.ok || !activities.ok) return false;
    if (context.value.fixed.length === 0 && activities.value.length === 0) return true;
    markTutorialSeen();
    return false;
  } catch {
    return false;
  }
}
