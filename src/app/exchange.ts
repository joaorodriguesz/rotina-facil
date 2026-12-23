// Exportar e importar (T-057; RF-19, RN-62, RN-71, RN-72, D-45, SEC-34; contrato C-4). Interface: tela 16 (T-058).
// Importar: prévia (nada muda) -> confirmação -> cópia de segurança -> substituição numa transação -> conferência ->
// descarte da cópia. Depois de concluída não há como voltar ao estado anterior dentro do app.
import type { DataError } from '../domain/model/data-error';
import { exportFileName, headerProblems, importSizeAllowed } from '../domain/model/export-format';
import type { ImportError, ImportWarnings } from '../domain/model/import-error';
import type { AppState } from '../domain/model/types';
import { buildInitialTypes, INITIAL_TYPE_COUNT } from '../domain/rules/routine-types';
import { err, ok } from '../domain/result';
import type { Result } from '../domain/result';
import { createBackup, discardBackup } from '../persistence/backup';
import { postChannelMessage, type ChannelLike } from '../persistence/channel';
import { runTransaction, type DataDb } from '../persistence/db';
import { canonicalize, readAll, replaceAll, validateBackupText } from '../persistence/exchange';
import { STORAGE_KEYS } from '../persistence/storage-keys';
import { isoWithOffset, systemClock, type Clock } from '../platform/clock';
import { EMPTY_ENTRY, setEntry } from './entry';
import { appDb } from './review';

export { canShareFile, copyText, downloadTextFile, shareTextFile } from '../platform/file-io';

/** Injetado pelo build (`vite.config.ts`); ausente nos testes. */
declare const __APP_VERSION__: string;
const BUILD_VERSION = typeof __APP_VERSION__ === 'string' ? __APP_VERSION__ : '0.0.0-dev';

export interface ExchangeOptions {
  readonly clock?: Clock;
  readonly open?: typeof appDb;
  /** Onde vive o banco de cópia (padrão: `indexedDB`). */
  readonly factory?: IDBFactory;
  readonly appVersion?: string;
  /** Avisa as outras abas de que os dados mudaram. */
  readonly notify?: () => void;
}

export interface ExportFile {
  /** `rotinafacil-AAAA-MM-DD.json`, data local. */
  readonly filename: string;
  readonly text: string;
}

/**
 * Aparelho em que os tipos iniciais ainda não foram gravados (só tarefas, ou nada): o arquivo os leva mesmo assim,
 * porque sem o tipo padrão ele não seria aceito na importação. Só em memória.
 */
function withInitialTypes(state: AppState, now: number): AppState {
  if (state.types.length > 0) return state;
  const ids = Array.from({ length: INITIAL_TYPE_COUNT }, (_, i) => state.counters.type + i + 1);
  return { ...state, types: buildInitialTypes(ids, now), counters: { ...state.counters, type: ids.at(-1)! } };
}

/**
 * Só lê (vale também em aba somente leitura) e NÃO marca a última exportação: gerar o texto não prova que a pessoa
 * ficou com ele. Depois de baixar, compartilhar ou copiar, chame `markExported`.
 */
export async function exportData({ clock = systemClock, open = appDb, appVersion = BUILD_VERSION }: ExchangeOptions = {}): Promise<
  Result<ExportFile, DataError>
> {
  const db = await open();
  if (!db.ok) return db;
  const state = await readAll(db.value);
  if (!state.ok) return state;
  const header = { exportedAt: isoWithOffset(clock.nowSeconds(), clock.utcOffsetMinutes()), appVersion };
  const problems = headerProblems(header); // relógio fora de 2000..2100 ou versão mal formada: o arquivo não importaria
  if (problems.length > 0) {
    return err({ code: 'INVALID_RECORD', issues: problems.map((path) => ({ code: 'OUT_OF_RANGE', path })) });
  }
  return ok({ filename: exportFileName(header.exportedAt.slice(0, 10)), text: canonicalize(withInitialTypes(state.value, clock.nowSeconds()), header) });
}

/** Dia de calendário local do instante, para contar dias entre dois carimbos. */
export const localDay = (clock: Clock, seconds: number): number => Math.floor((seconds + clock.utcOffsetMinutes() * 60) / 86_400);

/** D-45: grava `lastExportAt` = agora e desfaz o adiamento do lembrete. `READ_ONLY` na aba somente leitura. */
export async function markExported({ clock = systemClock, open = appDb }: ExchangeOptions = {}): Promise<Result<void, DataError>> {
  const db = await open();
  if (!db.ok) return db;
  return runTransaction(db.value, [], 'readwrite', async (tx) => {
    const device = await tx.device();
    if (!device.ok) return device;
    const { exportSnoozedAt: _snooze, ...rest } = device.value;
    const saved = await tx.putDevice({ ...rest, lastExportAt: clock.nowSeconds() });
    return saved.ok ? ok(undefined) : saved;
  });
}

/** Dias de calendário desde a última exportação; `null` = nunca (ou não deu para ler). */
export async function daysSinceExport({ clock = systemClock, open = appDb }: ExchangeOptions = {}): Promise<number | null> {
  const db = await open();
  if (!db.ok) return null;
  const device = await runTransaction(db.value, [], 'readonly', (tx) => tx.device());
  if (!device.ok || device.value.lastExportAt === undefined) return null;
  return Math.max(0, localDay(clock, clock.nowSeconds()) - localDay(clock, device.value.lastExportAt));
}

export type EntityName = 'types' | 'fixed' | 'activities' | 'weeks' | 'tasks' | 'subroutineItems';

export interface ImportSummary {
  /** Já validado e congelado: `confirmImport` usa este objeto, sem reler o arquivo. */
  readonly state: AppState;
  readonly counts: Readonly<Record<EntityName, number>>;
  /** Sobreposições legítimas: só contagens, não bloqueiam. */
  readonly warnings: ImportWarnings;
  readonly schemaVersion: number;
  readonly exportedAt: string;
  readonly basedOnDbVersion: number;
}

function deepFreeze<T>(value: T): T {
  if (typeof value === 'object' && value !== null) {
    Object.values(value).forEach(deepFreeze);
    Object.freeze(value);
  }
  return value;
}

/** Lê e valida o arquivo. Nada é alterado; descartar a prévia é só esquecer o objeto. */
export async function previewImport(
  file: Pick<Blob, 'size' | 'text'>,
  { open = appDb }: ExchangeOptions = {},
): Promise<Result<ImportSummary, readonly ImportError[] | DataError>> {
  if (!importSizeAllowed(file.size)) return err([{ code: 'FILE_TOO_LARGE', path: '' }]); // antes de ler (D-48)
  let text: string;
  try {
    text = await file.text();
  } catch {
    return err({ code: 'FILE_UNREADABLE' });
  }
  const valid = validateBackupText(text);
  if (!valid.ok) return valid;
  const db = await open();
  if (!db.ok) return db;
  const { backup, warnings } = valid.value;
  const { state } = backup;
  return ok(
    deepFreeze({
      state,
      counts: {
        types: state.types.length,
        fixed: state.fixed.length,
        activities: state.activities.length,
        weeks: state.weeks.length,
        tasks: state.tasks.length,
        subroutineItems: state.subroutineItems.length,
      },
      warnings,
      schemaVersion: backup.schemaVersion,
      exportedAt: backup.exportedAt,
      basedOnDbVersion: db.value.idb.version,
    }),
  );
}

export interface ImportDone {
  /** `false`: a cópia não pôde ser apagada agora; é tentada de novo na próxima abertura. A importação vale. */
  readonly backupDiscarded: boolean;
}

/** Compara o que está gravado com o que se quis gravar, pelo texto canônico. */
async function matches(db: DataDb, state: AppState): Promise<boolean> {
  const saved = await readAll(db);
  if (!saved.ok) return false;
  const header = { exportedAt: '', appVersion: '' };
  return canonicalize(saved.value, header) === canonicalize(state, header);
}

function notifyTabs(): void {
  if (typeof BroadcastChannel !== 'function') return;
  const channel = new BroadcastChannel(STORAGE_KEYS.channelName) as ChannelLike;
  postChannelMessage(channel, 'data-changed');
  channel.close();
}

async function runImport(
  summary: ImportSummary,
  { clock = systemClock, open = appDb, factory, notify = notifyTabs }: ExchangeOptions,
): Promise<Result<ImportDone, DataError>> {
  const db = await open();
  if (!db.ok) return db;
  const main = db.value;
  const canWrite = (): boolean => main.hooks?.canWrite() ?? true;
  if (!canWrite()) return err({ code: 'READ_ONLY' });
  if (main.idb.version !== summary.basedOnDbVersion) return err({ code: 'STALE_PREVIEW' });

  const now = clock.nowSeconds();
  const copy = await createBackup(main, { takenAt: now, targetVersion: main.idb.version }, { factory });
  if (!copy.ok) return copy;
  const replaced = await replaceAll(main, summary.state, copy.value.id, now);
  if (!replaced.ok) return replaced; // nada mudou; a cópia fica (DATA_MODEL, retenção)

  setEntry(EMPTY_ENTRY); // rascunhos em memória apontam para os dados antigos
  try {
    notify();
  } catch {
    // o aviso às outras abas é melhor esforço
  }
  if (!(await matches(main, summary.state))) {
    // desfaz a marca de "cópia consumida", senão a próxima abertura a apagaria
    await runTransaction(main, [], 'readwrite', (tx) => tx.putReplacedBackup(''));
    return err({ code: 'IMPORT_NOT_VERIFIED' });
  }
  const discarded = await discardBackup({ canWrite, factory });
  return ok({ backupDiscarded: discarded.ok });
}

let importing: Promise<unknown> = Promise.resolve();

/** Substitui tudo pelo conteúdo da prévia (RN-72). Uma importação por vez. Só chame depois do "sim" da pessoa. */
export function confirmImport(summary: ImportSummary, options: ExchangeOptions = {}): Promise<Result<ImportDone, DataError>> {
  const next = importing.then(() => runImport(summary, options));
  importing = next.catch(() => undefined);
  return next;
}
