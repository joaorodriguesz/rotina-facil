// Mini telas do tutorial (T-097): desenho em HTML e CSS, com dados de exemplo. Só enfeite (`aria-hidden`): o texto do
// passo diz o mesmo. Os nomes vêm das mesmas chaves das telas reais, para não divergirem.
import type { ComponentChildren } from 'preact';
import { faBars, faCalendarDay, faCalendarWeek, faCheck, faHouse, faListCheck, faPlus, faTriangleExclamation } from '../icons/fa-solid';
import { MENU_ICONS } from '../icons/menu';
import type { IconDef } from '../icons/types';
import { t, type MessageKey } from '../i18n/pt-BR';
import { durationLabel } from '../screens/format';
import { Icon } from './Icon';

export type PreviewName =
  | 'home'
  | 'week'
  | 'add'
  | 'day'
  | 'more'
  | 'subroutine'
  | 'check'
  | 'reminders'
  | 'form'
  | 'build';

type Tab = 'home' | 'week' | 'add' | 'day' | 'more';

const TABS: readonly { readonly tab: Tab; readonly icon: IconDef }[] = [
  { tab: 'home', icon: faHouse },
  { tab: 'week', icon: faCalendarWeek },
  { tab: 'add', icon: faPlus },
  { tab: 'day', icon: faCalendarDay },
  { tab: 'more', icon: faBars },
];

/** Botão de mentira (não é alvo de toque). `mark`: contorno de "toque aqui". */
function Fake({ name, primary, mark, icon }: { name: MessageKey; primary?: boolean; mark?: boolean; icon?: IconDef }) {
  return (
    <span class={['pv-btn', primary && 'primary', mark && 'mark', icon && 'menu'].filter(Boolean).join(' ')}>
      {icon && <Icon icon={icon} />}
      {t(name)}
    </span>
  );
}

function Field({ name, children }: { name: MessageKey; children: ComponentChildren }) {
  return (
    <span class="pv-field">
      <b>{t(name)}</b>
      <span>{children}</span>
    </span>
  );
}

const work = () => t('tutorial.sample.work');

function WeekGrid() {
  return (
    <span class="pv-week">
      {([0, 1, 2, 3, 4, 5, 6] as const).map((day) => (
        <span class="pv-day" key={day}>
          <b>{t(`day.short.${day}`)}</b>
          <span class={day < 5 ? 'pv-block' : 'pv-block none'} />
          <span class={day === 1 || day === 3 ? 'pv-block soft' : 'pv-block none'} />
        </span>
      ))}
    </span>
  );
}

const BODY: Record<PreviewName, () => ComponentChildren> = {
  home: () => (
    <span class="pv-card mark">
      <b>{t('home.now')}</b>
      <span>{t('home.until', { title: work(), time: '18:00' })}</span>
      <b>{t('home.next')}</b>
      <span>{t('home.startsIn', { title: t('tutorial.sample.study'), time: durationLabel(60), start: '19:00' })}</span>
    </span>
  ),
  week: () => <WeekGrid />,
  add: () => (
    <>
      <b>{t('form.kind')}</b>
      <Fake name="review.manualFixed" />
      <Fake name="review.manualActivity" />
    </>
  ),
  day: () => (
    <>
      <span class="pv-row">
        <span>09:00</span>
        <span class="pv-slot solid">{work()}</span>
      </span>
      <span class="pv-row">
        <span>18:00</span>
        <span class="pv-slot free">{t('day.addHere')}</span>
      </span>
      <span class="pv-row">
        <span>19:00</span>
        <span class="pv-slot soft">{t('tutorial.sample.study')}</span>
      </span>
    </>
  ),
  more: () => (
    <>
      <Fake name="tasks.title" icon={MENU_ICONS.tasks} />
      <Fake name="types.menu" icon={MENU_ICONS.types} />
      <Fake name="items.title" icon={MENU_ICONS.items} />
      <Fake name="settings.title" icon={MENU_ICONS.settings} />
      <Fake name="myUse.title" icon={MENU_ICONS.myUse} />
      <Fake name="exchange.title" icon={MENU_ICONS.exchange} />
      <Fake name="install.title" icon={MENU_ICONS.install} />
      <Fake name="invite.title" icon={MENU_ICONS.invite} />
      <Fake name="tutorial.again" icon={MENU_ICONS.tutorial} />
      <Fake name="about.menu" icon={MENU_ICONS.about} />
    </>
  ),
  subroutine: () => (
    <>
      <b>{work()}</b>
      <span class="pv-check">
        <span class="pv-box" />
        {t('tutorial.sample.step')}
      </span>
      <Field name="subroutine.new">
        <span class="pv-btn primary mark">+</span>
      </Field>
    </>
  ),
  check: () => (
    <>
      <span class="pv-check done">
        <span class="pv-box">
          <Icon icon={faCheck} />
        </span>
        {t('tutorial.sample.step')}
      </span>
      <span class="pv-row">
        <span>{t('subroutine.checked')}</span>
        <Fake name="undo.action" mark />
      </span>
      {/* um depois do outro: "Desmarcar todos" só aparece depois de tocar em "Editar" */}
      <span class="pv-row">
        <Fake name="review.edit" mark />
        <span>→</span>
        <Fake name="subroutine.uncheckAll" />
      </span>
    </>
  ),
  reminders: () => (
    <>
      <span class="pv-card warn">
        <span>{t('reminder.never')}</span>
        <Fake name="reminder.export" primary />
        <Fake name="reminder.later" />
      </span>
      <b>{t('home.reminders')}</b>
      <span class="pv-card">
        <span>
          <Icon icon={faListCheck} /> {t('subReminder.many', { type: work(), count: 2 })}
        </span>
      </span>
      <span class="pv-card">
        <span>
          <Icon icon={faTriangleExclamation} /> {t('home.notBuilt')}
        </span>
      </span>
    </>
  ),
  form: () => (
    <>
      <Fake name="review.manualFixed" primary />
      <Field name="review.field.title">{work()}</Field>
      <Field name="review.field.type">{work()}</Field>
      <span class="pv-chips">
        {([0, 1, 2, 3, 4, 5, 6] as const).map((day) => (
          <span class={day < 5 ? 'pv-chip on' : 'pv-chip'} key={day}>
            {t(`day.short.${day}`)}
          </span>
        ))}
      </span>
      <Field name="review.field.start">09:00</Field>
      <Field name="review.field.end">18:00</Field>
      <Fake name="form.save" primary mark />
    </>
  ),
  build: () => (
    <>
      <WeekGrid />
      <Fake name="week.build" primary mark />
    </>
  ),
};

/** Telas que têm um botão na barra de baixo; a barra aparece com ele destacado. */
const TAB_OF: Partial<Record<PreviewName, Tab>> = { home: 'home', week: 'week', add: 'add', day: 'day', more: 'more' };

export function TutorialPreview({ name }: { name: PreviewName }) {
  const current = TAB_OF[name];
  return (
    <div class="pv" aria-hidden="true">
      {/* os botões desenhados não funcionam: o rótulo avisa */}
      <span class="pv-label">{t('tutorial.example')}</span>
      <div class="pv-body">{BODY[name]()}</div>
      {current && (
        <div class="pv-nav">
          {TABS.map(({ tab, icon }) => (
            <span key={tab} class={tab === current ? 'pv-tab on' : 'pv-tab'}>
              {/* o "Adicionar" é redondo, como na barra real */}
              <span class={tab === 'add' ? 'pv-circle' : undefined}>
                <Icon icon={icon} />
              </span>
              <span>{t(`nav.${tab}`)}</span>
            </span>
          ))}
        </div>
      )}
    </div>
  );
}
