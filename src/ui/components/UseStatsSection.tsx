// Tela 18, semanas aceitas e ajustes (T-049; RF-23 parte 2, RN-26, RN-28, D-25). Só mostra o que já está no aparelho.
// Resultado sempre com ícone e texto, nunca só cor.
import type { UseStats } from '../../domain/rules/use-stats';
import { t } from '../i18n/pt-BR';
import { faCircleCheck, faCircleInfo, faCircleXmark } from '../icons/fa-solid';
import { Icon } from './Icon';

const RECENT = 8;

const DATE = new Intl.DateTimeFormat('pt-BR', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
const day = (date: string): string => DATE.format(new Date(`${date}T00:00:00Z`));
const lastDay = (weekStart: string): string => DATE.format(new Date(Date.parse(`${weekStart}T00:00:00Z`) + 6 * 86_400_000));

function Result({ ok, text }: { ok: boolean | null; text: string }) {
  const icon = ok === null ? faCircleInfo : ok ? faCircleCheck : faCircleXmark;
  const tone = ok === null ? 'status-line' : ok ? 'success' : 'error';
  return (
    <p class={tone}>
      <Icon icon={icon} />
      <span>{text}</span>
    </p>
  );
}

export function UseStatsSection({ stats }: { stats: UseStats }) {
  const { accepted, window, withinGoal } = stats;
  if (accepted.length === 0) {
    return (
      <>
        <h2>{t('myUse.weeks')}</h2>
        <p>{t('myUse.noWeeks')}</p>
      </>
    );
  }
  return (
    <>
      <h2>{t('myUse.weeks')}</h2>
      <p>{t('myUse.weeksTotal', { total: accepted.length })}</p>
      <p>{t('myUse.window', { from: day(window.from), to: day(window.to), count: window.accepted })}</p>
      {window.met ? (
        <Result ok={true} text={t('myUse.windowMet')} />
      ) : window.short ? (
        <Result ok={null} text={t('myUse.windowShort')} />
      ) : (
        <Result ok={false} text={t('myUse.windowMissed')} />
      )}
      <h2>{t('myUse.adjustments', { max: stats.maxAdjustments })}</h2>
      <p>{t('myUse.proportion', { count: withinGoal, total: accepted.length, percent: Math.round((withinGoal / accepted.length) * 100) })}</p>
      <Result ok={stats.majorityWithinGoal} text={t(stats.majorityWithinGoal ? 'myUse.majorityMet' : 'myUse.majorityMissed')} />
      <ul class="use-weeks">
        {accepted.slice(0, RECENT).map((week) => (
          <li key={week.weekStart}>
            <span>{t('myUse.weekRange', { from: day(week.weekStart), to: lastDay(week.weekStart) })}</span>
            <Result ok={week.withinGoal} text={`${t('myUse.weekAdjustments', { count: week.adjustments })}, ${t(week.withinGoal ? 'myUse.within' : 'myUse.above')}`} />
          </li>
        ))}
      </ul>
      {accepted.length > RECENT && <p class="hint">{t('myUse.recentOnly', { count: RECENT })}</p>}
    </>
  );
}
