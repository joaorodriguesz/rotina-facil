import { t } from './i18n/pt-BR';
const STATE = 'ativo';
export const A = ({ on, label }: { on: boolean; label: string }) => (
  <p class={on ? 'on' : STATE}>
    {t('nav.week')} {label} {on && t('nav.day')} {' · '} {STATE === 'ativo' ? label : null} {new Date().toLocaleDateString('pt-BR')}
  </p>
);
