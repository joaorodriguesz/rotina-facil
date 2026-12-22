// Tela "+ Adicionar" (T-032; telas 03 e 05; RF-01, RN-73). O texto vai ao interpretador LOCAL pela camada app; nada é
// gravado nem enviado. O resultado fica em memória para a revisão (T-033). Texto da pessoa só como texto (SEC-01).
import { useState } from 'preact/hooks';
import {
  answerEntry,
  countCharacters,
  excerptAt,
  getEntry,
  interpretEntry,
  INPUT_TEXT_MAX,
  ITEMS_MAX,
  setEntry,
  type EntryState,
  type InputProblem,
} from '../../app/entry';
import { Icon } from '../components/Icon';
import { Screen } from '../components/Screen';
import { faCircleCheck, faTriangleExclamation } from '../icons/fa-solid';
import { t, type MessageKey } from '../i18n/pt-BR';
import { Questions } from './Questions';

type Problem = InputProblem | 'not-understood' | 'failed';

const PROBLEMS: Record<Problem, MessageKey> = {
  empty: 'add.error.empty',
  'too-long': 'add.error.tooLong',
  'too-many-items': 'add.error.tooManyItems',
  'not-understood': 'add.error.notUnderstood',
  failed: 'add.error.failed',
};

/** Quantos trechos não entendidos são repetidos na tela; a contagem mostra o total. */
const EXCERPTS_MAX = 5;

function Excerpts({ text, entry }: { text: string; entry: EntryState }) {
  const unparsed = entry.base?.unparsed ?? [];
  if (unparsed.length === 0) return null;
  return (
    <div class="unparsed">
      <p>{t('done.unparsed', { count: unparsed.length })}</p>
      <ul>
        {unparsed.slice(0, EXCERPTS_MAX).map((u) => (
          <li key={u.span[0]}>{excerptAt(text, u.span)}</li>
        ))}
      </ul>
    </div>
  );
}

export function AddScreen() {
  const [entry, setState] = useState<EntryState>(getEntry);
  const [problem, setProblem] = useState<Problem | null>(null);
  const [busy, setBusy] = useState(false);
  const update = (next: EntryState) => {
    setEntry(next);
    setState(next);
  };

  const count = countCharacters(entry.text);
  const shownProblem: Problem | null = count > INPUT_TEXT_MAX ? 'too-long' : problem;
  const edit = (text: string) => {
    setProblem(null);
    update({ text, base: null, answers: {}, step: 'input' });
  };

  const understand = async () => {
    setBusy(true);
    setProblem(null);
    try {
      const out = await interpretEntry(entry.text);
      if (!out.ok) {
        setProblem(out.problem);
        return;
      }
      const base = out.result;
      const step = base.items.length === 0 ? 'input' : base.questions.length > 0 ? 'questions' : 'done';
      if (base.items.length === 0) setProblem('not-understood');
      update({ text: entry.text, base, answers: {}, step });
    } catch {
      setProblem('failed');
    } finally {
      setBusy(false);
    }
  };

  const back = () => update({ ...entry, step: 'input' });
  const example = (sentence: string) => (
    <button type="button" onClick={() => edit(sentence)}>
      {sentence}
    </button>
  );
  const { base } = entry;

  if (entry.step === 'questions' && base) {
    return (
      <Screen title={t('ask.title')}>
        <Questions
          text={entry.text}
          base={base}
          result={answerEntry(base, entry.answers)}
          answers={entry.answers}
          onAnswers={(answers) => update({ ...entry, answers })}
          onBack={back}
          onContinue={() => update({ ...entry, step: 'done' })}
        />
      </Screen>
    );
  }

  if (entry.step === 'done' && base) {
    return (
      <Screen title={t('add.title')}>
        <div class="stack done">
          <p class="success" role="status">
            <Icon icon={faCircleCheck} />
            <span>{t('done.items', { count: base.items.length })}</span>
          </p>
          <Excerpts text={entry.text} entry={entry} />
          <p class="hint">{t('done.notSaved')}</p>
          <button type="button" class="btn" onClick={back}>
            {t('ask.back')}
          </button>
        </div>
      </Screen>
    );
  }

  return (
    <Screen title={t('add.title')}>
      <div class="stack">
        <div>
          <label class="field">
            <span>{t('add.field')}</span>
            <textarea
              class="text-input"
              rows={6}
              value={entry.text}
              readOnly={busy}
              aria-invalid={shownProblem !== null}
              aria-describedby="add-help add-counter"
              onInput={(e) => edit(e.currentTarget.value)}
            />
          </label>
          <p class="hint" id="add-help">
            {t('add.help')}
          </p>
          <p class={count > INPUT_TEXT_MAX ? 'hint over' : 'hint'} id="add-counter">
            {t('add.counter', { count, max: INPUT_TEXT_MAX, items: ITEMS_MAX })}
          </p>
        </div>
        {shownProblem && (
          <p class="error" role="alert">
            <Icon icon={faTriangleExclamation} />
            <span>{t(PROBLEMS[shownProblem], { max: INPUT_TEXT_MAX, items: ITEMS_MAX })}</span>
          </p>
        )}
        {problem === 'not-understood' && <Excerpts text={entry.text} entry={entry} />}
        <button type="button" class="btn primary" disabled={busy} onClick={() => void understand()}>
          {busy ? t('add.busy') : t('add.submit')}
        </button>
        <div class="examples">
          <p class="hint">{t('add.examples')}</p>
          {example(t('add.example.study'))}
          {example(t('add.example.ask'))}
          {example(t('add.example.activity'))}
        </div>
        <p class="hint">{t('add.privacy')}</p>
      </div>
    </Screen>
  );
}
