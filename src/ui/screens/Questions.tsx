// Tela 05, "Falta um detalhe" (T-032; RN-31, RN-34, E-02). O texto da pessoa só aparece como nó de texto (SEC-01).
import { useEffect, useRef, useState } from 'preact/hooks';
import { excerptAt, FIXED_DURATION_MAX, type Answers } from '../../app/entry';
import type { InterpretResult, Question } from '../../interpreter/types';
import { Icon } from '../components/Icon';
import { faArrowLeft, faTriangleExclamation } from '../icons/fa-solid';
import { t, type MessageKey } from '../i18n/pt-BR';
import { durationLabel, timeLabel } from './format';

const GRID = 15;
const ACTIVITY_MINUTES_MAX = 480;
const WEEKDAYS = [0, 1, 2, 3, 4, 5, 6] as const;

interface FieldProps {
  readonly question: Question;
  readonly answer: number | string | undefined;
  readonly onAnswer: (value: number | string | undefined) => void;
}

function Choices({ question, answer, onAnswer, options, label }: FieldProps & { options: readonly number[]; label: (v: number) => string }) {
  return (
    <div class="choices">
      {options.map((value) => (
        <label class="chip" key={value}>
          <input type="radio" name={question.id} checked={answer === value} onChange={() => onAnswer(value)} />
          <span>{label(value)}</span>
        </label>
      ))}
    </div>
  );
}

/** Opções sugeridas e "Outro", com seletor só em múltiplos de 15 (RN-02). */
function Duration({ question, answer, onAnswer, max }: FieldProps & { max: number }) {
  const suggested = question.candidates.length > 0 ? question.candidates : [30, 60, 120];
  const [other, setOther] = useState(() => typeof answer === 'number' && !suggested.includes(answer));
  return (
    <>
      <div class="choices">
        {suggested.map((value) => (
          <label class="chip" key={value}>
            <input
              type="radio"
              name={question.id}
              checked={!other && answer === value}
              onChange={() => {
                setOther(false);
                onAnswer(value);
              }}
            />
            <span>{durationLabel(value)}</span>
          </label>
        ))}
        <label class="chip">
          <input
            type="radio"
            name={question.id}
            checked={other}
            onChange={() => {
              setOther(true);
              onAnswer(undefined);
            }}
          />
          <span>{t('ask.other')}</span>
        </label>
      </div>
      {other && (
        <label class="other">
          <span>{t('ask.otherLabel')}</span>
          <select value={answer ?? ''} onChange={(e) => onAnswer(Number(e.currentTarget.value) || undefined)}>
            <option value="">{t('ask.choose')}</option>
            {Array.from({ length: max / GRID }, (_, i) => (i + 1) * GRID).map((value) => (
              <option key={value} value={value}>
                {durationLabel(value)}
              </option>
            ))}
          </select>
        </label>
      )}
    </>
  );
}

function Days({ answer, onAnswer }: FieldProps) {
  const chosen = typeof answer === 'string' && answer !== '' ? answer.split(',').map(Number) : [];
  const toggle = (day: number) => {
    const next = chosen.includes(day) ? chosen.filter((d) => d !== day) : [...chosen, day].sort((a, b) => a - b);
    onAnswer(next.length > 0 ? next.join(',') : undefined);
  };
  return (
    <div class="choices">
      {WEEKDAYS.map((day) => (
        <label class="chip" key={day}>
          <input type="checkbox" checked={chosen.includes(day)} onChange={() => toggle(day)} />
          <span>{t(`day.short.${day}`)}</span>
        </label>
      ))}
    </div>
  );
}

function Control(props: FieldProps & { kind: 'fixed' | 'activity' | 'task' }) {
  const { question, answer, onAnswer, kind } = props;
  switch (question.field) {
    case 'days':
      return <Days {...props} />;
    case 'start':
    case 'end':
      return <Choices {...props} options={question.candidates} label={timeLabel} />;
    case 'sessions':
      return <Choices {...props} options={[1, 2, 3, 4, 5, 6, 7]} label={(count) => t('count.times', { count })} />;
    case 'duration':
    case 'minutes':
      return <Duration {...props} max={kind === 'activity' ? ACTIVITY_MINUTES_MAX : FIXED_DURATION_MAX} />;
    default:
      return (
        <input
          class="text-input"
          type="text"
          aria-label={t('ask.name')}
          value={typeof answer === 'string' ? answer : ''}
          onInput={(e) => onAnswer(e.currentTarget.value || undefined)}
        />
      );
  }
}

const LEGENDS: Record<string, MessageKey> = {
  days: 'ask.days',
  start: 'ask.start',
  end: 'ask.end',
  duration: 'ask.duration',
  sessions: 'ask.sessions',
  minutes: 'ask.minutes',
  title: 'ask.name',
};

export interface QuestionsProps {
  readonly text: string;
  readonly base: InterpretResult;
  readonly result: InterpretResult;
  readonly answers: Answers;
  readonly onAnswers: (answers: Answers) => void;
  readonly onBack: () => void;
  readonly onContinue: () => void;
}

export function Questions({ text, base, result, answers, onAnswers, onBack, onContinue }: QuestionsProps) {
  const first = useRef<HTMLFieldSetElement>(null);
  useEffect(() => first.current?.focus(), []);
  const pending = new Set(result.questions.map((q) => q.id));
  // as respondidas continuam na tela (para mudar de ideia); uma pergunta nova entra junto do seu item
  const shown = [...base.questions, ...result.questions.filter((q) => !base.questions.some((b) => b.id === q.id))].sort(
    (a, b) => a.itemIndex - b.itemIndex,
  );
  const answer = (id: string, value: number | string | undefined) => {
    const { [id]: _previous, ...rest } = answers;
    onAnswers(value === undefined ? rest : { ...rest, [id]: value });
  };

  return (
    <div class="flow">
      <button type="button" class="btn quiet back" onClick={onBack}>
        <Icon icon={faArrowLeft} />
        <span>{t('ask.back')}</span>
      </button>
      {shown.map((question, index) => {
        const invalid = answers[question.id] !== undefined && pending.has(question.id);
        return (
          <fieldset class="question" key={question.id} ref={index === 0 ? first : undefined} tabIndex={-1}>
            <legend>{t(LEGENDS[question.field] ?? 'ask.name')}</legend>
            <p class="hint">
              <span>{t('ask.about')}</span> <mark>{excerptAt(text, question.span)}</mark>
            </p>
            <Control
              question={question}
              kind={base.items[question.itemIndex]?.kind ?? 'fixed'}
              answer={answers[question.id]}
              onAnswer={(value) => answer(question.id, value)}
            />
            {invalid && (
              <p class="error" role="alert">
                <Icon icon={faTriangleExclamation} />
                <span>{t(question.field === 'title' ? 'ask.invalidName' : 'ask.invalid')}</span>
              </p>
            )}
          </fieldset>
        );
      })}
      <p class="hint">{t('ask.privacy')}</p>
      <p class="hint" aria-live="polite">
        {pending.size > 0 ? t('ask.pending') : ''}
      </p>
      <button type="button" class="btn primary" disabled={pending.size > 0} onClick={onContinue}>
        {t('ask.continue')}
      </button>
    </div>
  );
}
