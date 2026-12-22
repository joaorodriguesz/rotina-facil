// Contrato do interpretador (T-020; ARCHITECTURE seção 6; RN-30, RN-31, RN-34, RN-35).
// Só tipos: `domain` entra por `import type` (check-layers). Texto de tela não mora aqui: avisos e perguntas
// saem como CÓDIGOS estáveis e a UI os traduz por catálogo (i18n).
import type { Priority } from '../domain/model/types';
import type { DayOfWeek } from '../domain/time/calendar';

/** Trecho do texto original, em unidades UTF-16: [início, fim) (como `String.prototype.slice`). */
export type Span = readonly [start: number, end: number];

/** Minutos do dia (0..1440). O interpretador NÃO arredonda à grade (RN-02): isso é de T-021. */
export type MinuteOfDay = number;

export type PeriodId = 'manha' | 'tarde' | 'noite' | 'madrugada';

/** Como o valor foi obtido: 'explicit' escrito, 'deduced' por dedução única (RN-34), 'rounded' ajustado à grade (RN-02). */
export type FieldOrigin = 'explicit' | 'deduced' | 'rounded';

/** Aviso por campo, mostrado na revisão (RF-05). */
export type NoteCode =
  | 'marker-shared-by-range'
  | 'range-deduced'
  | 'end-from-duration'
  /** Total semanal dividido em sessões (RN-14, D-23: "estudar 2h por semana" = 2 x 60 min). */
  | 'total-split'
  /** Sem palavra de prioridade: média por RN-15 (é a regra, não um chute). */
  | 'default-priority';

/** Valor lido de UM campo, com a origem e o trecho de onde veio (tela de revisão 06). */
export interface Field<T> {
  readonly value: T;
  readonly origin: FieldOrigin;
  readonly span: Span;
  readonly note?: NoteCode;
  /** Valor lido antes do arredondamento à grade (RN-02), só quando `origin` é 'rounded' ("ajustei de 9h07 para 09:00"). */
  readonly adjustedFrom?: MinuteOfDay;
}

export interface WindowPreference {
  readonly period: PeriodId;
  /** true = restrição ("só à noite", RN-13); false = preferência (RN-12). */
  readonly strict: boolean;
}

export type FixedField = 'title' | 'days' | 'start' | 'end';
export type ActivityField = 'title' | 'sessions' | 'minutes';
export type TaskField = 'title';

/**
 * Item lido. A entrada de TAREFA por texto está só no tipo: RF-15 do PRD não pede entrada por texto
 * (a confirmar com business-product); nenhuma implementação a produz ainda.
 */
export type ParsedItem =
  | {
      readonly kind: 'fixed';
      /** Campo não lido fica AUSENTE (nunca um valor chutado), consta em `missing` e tem pergunta em `questions`. */
      readonly fields: {
        readonly title?: Field<string>;
        readonly typeId?: Field<number>;
        readonly days?: Field<readonly DayOfWeek[]>;
        readonly start?: Field<MinuteOfDay>;
        readonly end?: Field<MinuteOfDay>;
        /** Duração dita ("por 1 hora"), em minutos: guardada para calcular o fim quando o início for respondido. */
        readonly duration?: Field<number>;
      };
      readonly missing: readonly FixedField[];
      /** Atravessa a meia-noite (RN-66): o interpretador só marca; a divisão em par de blocos é do domínio. */
      readonly crossesMidnight?: true;
    }
  | {
      readonly kind: 'activity';
      /** Campo não lido fica AUSENTE (nunca um valor chutado), consta em `missing` e tem pergunta em `questions`. */
      readonly fields: {
        readonly title?: Field<string>;
        readonly typeId?: Field<number>;
        /** Sessões por semana (1..7, RN-11). */
        readonly sessions?: Field<number>;
        /** Minutos por sessão (múltiplo de 15, 15..480, RN-10). Na divisão de total (RN-14) é a maior sessão. */
        readonly minutes?: Field<number>;
        /**
         * Só quando veio de total semanal (RN-14): minutos de cada sessão, na ordem ("105 min" = 60 + 45).
         * Se o total foi arredondado, `origin` é 'rounded' e `adjustedFrom` é o TOTAL lido.
         */
        readonly split?: Field<readonly number[]>;
        readonly priority?: Field<Priority>;
        readonly window?: Field<WindowPreference>;
      };
      readonly missing: readonly ActivityField[];
    }
  | {
      readonly kind: 'task';
      readonly fields: {
        readonly title: Field<string>;
        readonly date?: Field<string>;
        readonly start?: Field<MinuteOfDay>;
      };
      readonly missing: readonly TaskField[];
    };

export type QuestionReason =
  | 'time-no-period'
  | 'time-marker-out-of-range'
  | 'field-missing'
  /** Valor fora do limite (duração acima de 8 h, RN-10; fora de 1 a 7 sessões, RN-11). */
  | 'out-of-range'
  /** Total semanal que exigiria mais de 7 sessões (RN-14): pergunta frequência e duração. */
  | 'total-too-large';

/** Pergunta de campo faltante ou ambíguo (RN-31, RN-34). `candidates` = valores sugeridos (minutos do dia). */
export interface Question {
  readonly id: string;
  readonly itemIndex: number;
  readonly field: string;
  readonly reason: QuestionReason;
  readonly span: Span;
  readonly candidates: readonly number[];
}

/** "Não entendi" (RN-32): o trecho exato, nunca um chute. */
export interface Unparsed {
  readonly span: Span;
  readonly text: string;
  readonly reason: string;
}

export interface TypeRef {
  readonly id: number;
  readonly name: string;
}

export interface InterpretInput {
  /** 1..2000 caracteres (RN-73). Acima disso o interpretador devolve "Não entendi" (reason text-too-long) sem processar. */
  readonly text: string;
  readonly context: {
    readonly today: string;
    readonly weekStart: DayOfWeek;
    readonly types: readonly TypeRef[];
    readonly activeDay: { readonly start: MinuteOfDay; readonly end: MinuteOfDay };
  };
  /** Respostas a perguntas anteriores, por `Question.id`. */
  readonly answers?: Readonly<Record<string, number | string>>;
}

/** items: no máximo 50 (RN-73). */
export interface InterpretResult {
  readonly items: readonly ParsedItem[];
  readonly questions: readonly Question[];
  readonly unparsed: readonly Unparsed[];
}

/** Interface trocável (RN-30, D-04): assíncrona para admitir outra implementação; pura (mesma entrada, mesma saída). */
export interface Interpreter {
  readonly id: string;
  readonly version: string;
  interpret(input: InterpretInput): Promise<InterpretResult>;
}
