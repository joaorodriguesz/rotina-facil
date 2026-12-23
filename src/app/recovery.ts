// Saídas da recuperação e da tela 18 (T-060; D-50, SEC-34, SEC-35): ver e descartar a cópia de segurança e baixar o
// despejo bruto. Nada é enviado nem registrado.
import { discardBackup, readBackup } from '../persistence/backup';
import { readRawData } from '../persistence/raw-dump';
import { isoWithOffset, systemClock, type Clock } from '../platform/clock';
import { downloadTextFile } from '../platform/file-io';
import { claimWriterRole, STORAGE_HOOKS } from './storage-status';

/** Injetado pelo build (`vite.config.ts`); ausente nos testes. */
declare const __APP_VERSION__: string;

export interface SafetyCopy {
  /** `AAAA-MM-DD` local; `null` = há uma cópia que não dá para ler. */
  readonly date: string | null;
  /** `false` = aba somente leitura (RN-75). */
  readonly canDiscard: boolean;
}

const localDate = (clock: Clock, seconds: number): string => isoWithOffset(seconds, clock.utcOffsetMinutes()).slice(0, 10);

/** `null` = não há cópia (ou não há banco neste navegador). */
export async function loadSafetyCopy(clock: Clock = systemClock): Promise<SafetyCopy | null> {
  await claimWriterRole();
  const copy = await readBackup();
  if (copy.ok && copy.value === null) return null;
  if (!copy.ok && copy.error.code === 'DB_UNAVAILABLE') return null;
  const date = copy.ok && copy.value ? localDate(clock, copy.value.takenAt) : null;
  return { date, canDiscard: STORAGE_HOOKS.canWrite() };
}

/** Só depois do "sim" da pessoa. `false` = a cópia não foi apagada agora. */
export async function discardSafetyCopy(): Promise<boolean> {
  await claimWriterRole();
  return (await discardBackup({ canWrite: STORAGE_HOOKS.canWrite })).ok;
}

/** Baixa `rotinafacil-raw-AAAA-MM-DD.json` e devolve o nome; `null` = não deu para ler. Só chame a partir de um toque. */
export async function downloadRawData(clock: Clock = systemClock): Promise<string | null> {
  const raw = await readRawData();
  if (!raw.ok) return null;
  const now = clock.nowSeconds();
  const name = `rotinafacil-raw-${localDate(clock, now)}.json`;
  const header = {
    format: 'rotinafacil-raw',
    appVersion: typeof __APP_VERSION__ === 'string' ? __APP_VERSION__ : '0.0.0-dev',
    exportedAt: isoWithOffset(now, clock.utcOffsetMinutes()),
  };
  downloadTextFile(name, JSON.stringify({ ...header, ...raw.value }, null, 2));
  return name;
}
