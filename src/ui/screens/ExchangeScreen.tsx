// Tela 16, "Exportar e importar" (T-058; RF-19, RN-62, RN-70, SEC-34, SEC-35). Nenhum canal de saída age sem toque.
// "Apagar todos os meus dados" leva à tela 24 (T-061).
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import {
  canShareFile,
  confirmImport,
  copyText,
  daysSinceExport,
  downloadTextFile,
  exportData,
  markExported,
  previewImport,
  shareTextFile,
  type ExportFile,
  type ImportSummary,
} from '../../app/exchange';
import { onUndone } from '../../app/history';
import { loadReminderInterval, saveReminderInterval } from '../../app/export-reminder';
import { Icon } from '../components/Icon';
import { Screen } from '../components/Screen';
import { faArrowLeft, faCircleCheck, faCircleXmark, faTriangleExclamation } from '../icons/fa-solid';
import { importErrorMessage } from '../i18n/import-error-message';
import { t, type MessageKey } from '../i18n/pt-BR';
import { useUnsaved } from '../useUnsaved';
import { reloadAfterImport } from '../import-notice';
import { useTapGuard } from '../tap-guard';

const SHOWN_ERRORS = 5;
const INTERVALS = [7, 14, 30, 90];

type Errors = Extract<Awaited<ReturnType<typeof previewImport>>, { ok: false }>['error'];
type Import =
  | { readonly step: 'idle' | 'reading' }
  | { readonly step: 'invalid'; readonly errors: Errors }
  | { readonly step: 'failed'; readonly message: MessageKey }
  | { readonly step: 'preview' | 'saving'; readonly name: string; readonly summary: ImportSummary };

/** `2026-12-20T14:03:00-03:00` -> `20/12/2026` e `14:03`, como gravado no arquivo. */
const savedAt = (iso: string) => ({ date: iso.slice(0, 10).split('-').reverse().join('/'), time: iso.slice(11, 16) });

function lastExportText(days: number | null): string {
  if (days === null) return t('exchange.never');
  if (days === 0) return t('exchange.today');
  return days === 1 ? t('exchange.yesterday') : t('exchange.daysAgo', { days });
}

/** "Alterável" (RN-72): o intervalo do lembrete. Não há opção de desligar. */
function ReminderInterval({ onSaved }: { onSaved: () => void }) {
  const [days, setDays] = useState<number | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let alive = true;
    void loadReminderInterval()
      .then((d) => alive && setDays(d))
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, []);

  async function change(next: number) {
    const saved = await saveReminderInterval(next).catch(() => null);
    setFailed(!saved?.ok);
    // falhou: a lista volta a mostrar o que está gravado
    setDays(saved?.ok ? next : await loadReminderInterval().catch(() => days));
    if (saved?.ok) onSaved();
  }

  if (days === null) return null;
  // um arquivo importado pode trazer outro número: ele também aparece
  const options = INTERVALS.includes(days) ? INTERVALS : [...INTERVALS, days].sort((a, b) => a - b);
  return (
    <div class="other">
      <label class="field">
        {t('reminder.interval')}
        <select value={String(days)} onChange={(event) => void change(Number(event.currentTarget.value))}>
          {options.map((option) => (
            <option key={option} value={String(option)}>
              {option === 1 ? t('reminder.everyOne') : t('reminder.every', { days: option })}
            </option>
          ))}
        </select>
      </label>
      {failed && (
        <p class="error" role="alert">
          <Icon icon={faTriangleExclamation} />
          <span>{t('reminder.intervalFailed')}</span>
        </p>
      )}
    </div>
  );
}

export function ExportSection({ withInterval = true }: { withInterval?: boolean }) {
  // `undefined` = preparando; `null` = erro. O texto fica pronto antes do toque: compartilhar e copiar exigem o gesto.
  const [file, setFile] = useState<ExportFile | null | undefined>(undefined);
  const [days, setDays] = useState<number | null | undefined>(undefined);
  const [result, setResult] = useState<{ readonly ok: boolean; readonly text: string } | null>(null);
  const [attempt, setAttempt] = useState(0);
  // copiar não prova que a pessoa guardou o texto (T-058, M2): só conta quando ela confirma
  const [copied, setCopied] = useState(false);
  // o arquivo pronto é o de antes do desfazer: prepara de novo
  useEffect(
    () =>
      onUndone(() => {
        setFile(undefined);
        setResult(null);
        setCopied(false);
        setAttempt((n) => n + 1);
      }),
    [],
  );

  useEffect(() => {
    let alive = true;
    void exportData()
      .then((r) => alive && setFile(r.ok ? r.value : null))
      .catch(() => alive && setFile(null));
    void daysSinceExport()
      .then((d) => alive && setDays(d))
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, [attempt]);

  async function exported(text: string) {
    setResult({ ok: true, text });
    try {
      // falhou (ex.: aba só para leitura): o arquivo saiu do mesmo jeito, só a data não é anotada
      if ((await markExported()).ok) setDays(0);
    } catch {
      // idem
    }
  }

  function download(ready: ExportFile) {
    setCopied(false);
    downloadTextFile(ready.filename, ready.text);
    void exported(t('exchange.downloaded', { name: ready.filename }));
  }

  async function share(ready: ExportFile) {
    setResult(null);
    setCopied(false);
    const outcome = await shareTextFile(ready.filename, ready.text);
    if (outcome === 'shared') await exported(t('exchange.shared'));
    else if (outcome === 'failed') setResult({ ok: false, text: t('exchange.shareFailed') });
  }

  async function copy(ready: ExportFile) {
    setResult(null);
    setCopied(false);
    if (await copyText(ready.text)) {
      setCopied(true);
      setResult({ ok: true, text: t('exchange.copied') });
    } else setResult({ ok: false, text: t('exchange.copyFailed') });
  }

  async function kept() {
    const saved = await markExported().catch(() => null);
    setCopied(!saved?.ok);
    if (saved?.ok) setDays(0);
    setResult({ ok: saved?.ok === true, text: t(saved?.ok ? 'exchange.copyNoted' : 'exchange.copyNotNoted') });
  }

  return (
    <section class="stack">
      <h2>{t('exchange.export')}</h2>
      <p>{t('exchange.exportHint')}</p>
      {days !== undefined && <p class="hint">{lastExportText(days)}</p>}
      <p class="plain-warning">
        <Icon icon={faTriangleExclamation} />
        <span>{t('exchange.plainText')}</span>
      </p>
      {file === undefined && (
        <p class="hint" role="status">
          {t('exchange.preparing')}
        </p>
      )}
      {file === null && (
        <>
          <p class="error" role="alert">
            <Icon icon={faTriangleExclamation} />
            <span>{t('exchange.exportFailed')}</span>
          </p>
          <button
            type="button"
            class="btn"
            onClick={() => {
              setFile(undefined);
              setAttempt(attempt + 1);
            }}
          >
            {t('review.retry')}
          </button>
        </>
      )}
      {file && (
        <>
          <button type="button" class="btn primary" onClick={() => download(file)}>
            {t('exchange.download')}
          </button>
          {canShareFile(file.filename, file.text) && (
            <button type="button" class="btn" onClick={() => void share(file)}>
              {t('exchange.share')}
            </button>
          )}
          <button type="button" class="btn" onClick={() => void copy(file)}>
            {t('exchange.copy')}
          </button>
        </>
      )}
      {result && (
        <p class={result.ok ? 'success' : 'error'} role={result.ok ? 'status' : 'alert'}>
          <Icon icon={result.ok ? faCircleCheck : faTriangleExclamation} />
          <span>{result.text}</span>
        </p>
      )}
      {copied && (
        <button type="button" class="btn" onClick={() => void kept()}>
          {t('exchange.copyKept')}
        </button>
      )}
      {/* o arquivo leva as configurações: é preparado de novo depois da mudança */}
      {withInterval && <ReminderInterval onSaved={() => setAttempt((n) => n + 1)} />}
    </section>
  );
}

function InvalidFile({ errors }: { errors: Errors }) {
  const list = Array.isArray(errors) ? errors : null;
  return (
    <div role="alert" class="stack">
      <p class="error">
        <Icon icon={faCircleXmark} />
        <span>{t(list ? 'exchange.invalid' : 'exchange.unreadable')}</span>
      </p>
      {list && (
        <ul class="problems">
          {list.slice(0, SHOWN_ERRORS).map((error) => (
            <li key={`${error.code} ${error.path}`}>{importErrorMessage(error)}</li>
          ))}
        </ul>
      )}
      {list && list.length > SHOWN_ERRORS && <p class="hint">{t('exchange.moreProblems', { count: list.length - SHOWN_ERRORS })}</p>}
    </div>
  );
}

function ImportSection() {
  const [state, setState] = useState<Import>({ step: 'idle' });
  const input = useRef<HTMLInputElement>(null);
  const cancel = useRef<HTMLButtonElement>(null);
  const latest = useRef(0);
  useTapGuard(state.step);

  // no mesmo commit da prévia: com useEffect o foco chegava depois e tirava quem já estava em "Substituir tudo"
  useLayoutEffect(() => {
    if (state.step === 'preview') cancel.current?.focus();
  }, [state.step]);
  // sair da tela descarta a leitura em andamento
  useEffect(() => () => void (latest.current += 1), []);

  async function choose(file: File) {
    const turn = (latest.current += 1);
    setState({ step: 'reading' });
    let next: Import;
    try {
      const preview = await previewImport(file);
      next = preview.ok ? { step: 'preview', name: file.name, summary: preview.value } : { step: 'invalid', errors: preview.error };
    } catch {
      next = { step: 'failed', message: 'exchange.error.failed' };
    }
    if (turn === latest.current) setState(next);
  }

  async function replace(name: string, summary: ImportSummary) {
    setState({ step: 'saving', name, summary });
    try {
      const done = await confirmImport(summary);
      if (done.ok) return reloadAfterImport(done.value.backupDiscarded ? 'ok' : 'backup-pending');
      const { code } = done.error;
      // os dados JÁ foram trocados: recarrega e avisa; nunca dizer que nada mudou
      if (code === 'IMPORT_NOT_VERIFIED') return reloadAfterImport('unverified');
      setState({
        step: 'failed',
        message:
          code === 'READ_ONLY'
            ? 'storage.readOnlyWrite'
            : code === 'STORAGE_FULL'
              ? 'storage.full'
              : code === 'STALE_PREVIEW'
                ? 'exchange.error.stale'
                : 'exchange.error.failed',
      });
    } catch {
      setState({ step: 'failed', message: 'exchange.error.unknown' });
    }
  }

  const busy = state.step === 'reading' || state.step === 'saving';
  // T-066: trocar de versão no meio perderia a prévia ou interromperia a importação
  useUnsaved(busy || state.step === 'preview');

  return (
    <section class="stack">
      <h2>{t('exchange.import')}</h2>
      <p>{t('exchange.importHint')}</p>
      <input
        ref={input}
        type="file"
        hidden
        accept=".json,.txt,application/json,text/plain"
        aria-label={t('exchange.choose')}
        onChange={(event) => {
          const field = event.currentTarget;
          const file = field.files?.[0];
          if (file) void choose(file);
          field.value = ''; // o mesmo arquivo pode ser escolhido de novo
        }}
      />
      <button type="button" class="btn" disabled={busy} onClick={() => input.current?.click()}>
        {t('exchange.choose')}
      </button>
      {state.step === 'reading' && (
        <p class="hint" role="status">
          {t('exchange.reading')}
        </p>
      )}
      {state.step === 'invalid' && <InvalidFile errors={state.errors} />}
      {state.step === 'failed' && (
        <p class="error" role="alert">
          <Icon icon={faTriangleExclamation} />
          <span>{t(state.message)}</span>
        </p>
      )}
      {(state.step === 'preview' || state.step === 'saving') && (
        <div class="summary" role="group" aria-label={t('exchange.summary')}>
          <strong>{state.name}</strong>
          <p class="hint">{t('exchange.savedAt', savedAt(state.summary.exportedAt))}</p>
          <ul>
            <li>{t('exchange.count.fixed', { count: state.summary.counts.fixed })}</li>
            <li>{t('exchange.count.activities', { count: state.summary.counts.activities })}</li>
            <li>{t('exchange.count.weeks', { count: state.summary.counts.weeks })}</li>
            <li>{t('exchange.count.tasks', { count: state.summary.counts.tasks })}</li>
            <li>{t('exchange.count.subroutineItems', { count: state.summary.counts.subroutineItems })}</li>
            <li>{t('exchange.count.types', { count: state.summary.counts.types })}</li>
          </ul>
          <p>{t('exchange.replaceWarning')}</p>
          <button type="button" class="btn danger" disabled={busy} onClick={() => void replace(state.name, state.summary)}>
            {t('exchange.replace')}
          </button>
          <button ref={cancel} type="button" class="btn" disabled={busy} onClick={() => setState({ step: 'idle' })}>
            {t('items.cancel')}
          </button>
          {state.step === 'saving' && (
            <p class="hint" role="status">
              {t('exchange.saving')}
            </p>
          )}
        </div>
      )}
    </section>
  );
}

export function ExchangeScreen() {
  return (
    <Screen title={t('exchange.title')}>
      <div class="stack exchange">
        <a class="btn quiet back" href="#/mais">
          <Icon icon={faArrowLeft} />
          <span>{t('more.title')}</span>
        </a>
        <ExportSection />
        <ImportSection />
        <a class="btn danger" href="#/apagar">
          {t('erase.title')}
        </a>
      </div>
    </Screen>
  );
}
