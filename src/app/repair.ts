// "Reparar o app" da tela 18 (T-067): não repara por cima de algo sem salvar, porque o app recarrega.
import { STORAGE_KEYS } from '../persistence/storage-keys';
import { repairAppFiles, type RepairResult } from '../platform/repair';
import { unsavedAnywhere } from './update';

export async function repairApp(): Promise<RepairResult | 'unsaved'> {
  if (await unsavedAnywhere()) return 'unsaved';
  return repairAppFiles(STORAGE_KEYS.cachePrefix, STORAGE_KEYS.openLockName);
}
