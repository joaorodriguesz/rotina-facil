// Tela "+ Adicionar" (T-032, T-033; telas 03, 05 e 06; RF-01, RF-05, RN-73). O texto vai ao interpretador LOCAL pela camada
// app; só a revisão grava, e só ao "Confirmar". Texto da pessoa só como texto (SEC-01).
import { useEffect, useState } from 'preact/hooks';
import {
  answerEntry,
  countCharacters,
  EMPTY_ENTRY,
  getEntry,
  interpretEntry,
  presentedQuestions,
  INPUT_TEXT_MAX,
  ITEMS_MAX,
  saveEntry,
  setEntry,
  subscribeEntry,
  type EntryState,
  type InputProblem,
} from '../../app/entry';
import { discardEntry } from '../../app/review';
import { Icon } from '../components/Icon';
import { Screen } from '../components/Screen';
import { faCircleCheck, faTriangleExclamation } from '../icons/fa-solid';
import { t, type MessageKey } from '../i18n/pt-BR';
import { Questions } from './Questions';
import { ReviewScreen } from './ReviewScreen';

type Problem = InputProblem | 'not-understood' | 'failed';

const PROBLEMS: Record<Problem, MessageKey> = {
  empty: 'add.error.empty',
  'too-long': 'add.error.tooLong',
  'too-many-items': 'add.error.tooManyItems',
  'not-understood': 'add.error.notUnderstood',
  failed: 'add.error.failed',
};

export function AddScreen() {
  const [entry, setState] = useState<EntryState>(getEntry);
  const [problem, setProblem] = useState<Problem | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    const unsubscribe = subscribeEntry(setState);
    setState(getEntry()); // a gravação pode ter terminado entre o desenho e a inscrição
    return unsubscribe;
  }, []);
  const update = setEntry;

  const count = countCharacters(entry.text);
  const shownProblem: Problem | null = count > INPUT_TEXT_MAX ? 'too-long' : problem;
  const edit = (text: string) => {
    setProblem(null);
    update({ ...EMPTY_ENTRY, text });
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
      // só trechos não entendidos também vão à revisão: lá há o cadastro manual (RF-06)
      const nothing = base.items.length === 0 && base.unparsed.length === 0;
      const step = nothing ? 'input' : base.questions.length > 0 ? 'questions' : 'review';
      if (nothing) setProblem('not-understood');
      update({ ...EMPTY_ENTRY, text: entry.text, base, step });
    } catch {
      setProblem('failed');
    } finally {
      setBusy(false);
    }
  };

  const back = () => update({ ...entry, step: 'input', review: null });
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
          onContinue={() => update({ ...entry, step: 'review', review: null })}
        />
      </Screen>
    );
  }

  if (entry.step === 'review' && base) {
    return (
      <Screen title={t('review.title')}>
        <ReviewScreen
          text={entry.text}
          answers={entry.answers}
          questionsAsked={presentedQuestions(base, entry.answers).length}
          review={entry.review}
          onReview={(review) => update({ ...getEntry(), review, saveFailure: null })}
          onBack={back}
          onDiscard={() => void discardEntry()}
          saving={entry.saving}
          failure={entry.saveFailure}
          onConfirm={(save) => void saveEntry(save)}
        />
      </Screen>
    );
  }

  if (entry.step === 'saved') {
    return (
      <Screen title={t('add.title')}>
        <div class="stack done">
          <p class="success" role="status">
            <Icon icon={faCircleCheck} />
            <span>{entry.savedCount === 1 ? t('saved.one') : t('saved.many', { count: entry.savedCount })}</span>
          </p>
          <p class="hint">{t('saved.hint')}</p>
          <button type="button" class="btn" onClick={() => update(EMPTY_ENTRY)}>
            {t('saved.more')}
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
        <a class="btn" href="#/novo">
          {t('add.manual')}
        </a>
        <a class="btn" href="#/itens">
          {t('items.title')}
        </a>
      </div>
    </Screen>
  );
}
