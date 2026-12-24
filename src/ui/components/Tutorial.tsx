// Tutorial (T-096, T-097; D-81): diálogo modal (foco preso, Esc fecha). Fechar de qualquer jeito conta como visto.
// A guarda de toque duplo só é armada ao abrir e ao fechar, não a cada passo: "Próximo" fica no mesmo lugar e
// toques seguidos têm de valer. No iPhone sem o app instalado, instalar vem antes de cadastrar (RN-76).
import { useEffect, useRef, useState } from 'preact/hooks';
import { isIos } from '../../app/install';
import { hasNoItems } from '../../app/items';
import { markTutorialSeen } from '../../app/tutorial';
import { t, type MessageKey } from '../i18n/pt-BR';
import { useTapGuard } from '../tap-guard';
import { useInstall } from '../useInstall';
import { TutorialPreview, type PreviewName } from './TutorialPreview';

interface Step {
  readonly preview: PreviewName;
  readonly title: MessageKey;
  readonly text: readonly MessageKey[];
}

const step = (preview: PreviewName, lines: number): Step => ({
  preview,
  title: `tutorial.${preview}.title` as MessageKey,
  text: Array.from({ length: lines }, (_, i) => `tutorial.${preview}.${i + 1}` as MessageKey),
});

// um passo, uma ideia: a barra de baixo, os recursos que existem e o primeiro cadastro
const STEPS: readonly Step[] = [
  step('home', 2),
  step('week', 2),
  step('add', 2),
  step('day', 2),
  step('more', 2),
  step('subroutine', 3),
  step('check', 4),
  step('reminders', 3),
  step('form', 4),
  step('build', 2),
];

export function Tutorial({ onClose }: { onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const next = useRef<HTMLButtonElement>(null);
  const body = useRef<HTMLDivElement>(null);
  const [index, setIndex] = useState(0);
  const current = STEPS[index]!;
  const last = index === STEPS.length - 1;
  useTapGuard('tutorial');
  const { installed } = useInstall();
  const installFirst = isIos() && !installed;
  // o aviso entra nos passos que falam dos dados e do cadastro final
  const warn = installFirst && (current.preview === 'reminders' || last);
  const [hasItems, setHasItems] = useState(false);
  useEffect(() => void hasNoItems().then((none) => setHasItems(!none)), []);
  const firstLabel = t(hasItems ? 'tutorial.addMore' : 'tutorial.first');
  useEffect(() => {
    dialog.current?.showModal();
    next.current?.focus();
  }, []);
  // o passo novo começa do alto
  useEffect(() => void body.current?.scrollTo(0, 0), [index]);
  // O evento `close` só chega depois de o diálogo já ter sumido: a marca é gravada antes de fechar (botões) e no
  // `cancel` (Esc e "voltar" do Android); `onClose` cobre qualquer outro caminho.
  const close = () => {
    markTutorialSeen();
    dialog.current?.close();
  };
  // só leva à tela: nada é criado sem a pessoa preencher e salvar
  const go = (hash: string) => {
    close();
    window.location.hash = hash;
  };
  const first = () => go('#/adicionar');
  const back = () => {
    setIndex(index - 1);
    // no primeiro passo "Voltar" some: o foco não pode se perder
    if (index === 1) next.current?.focus();
  };
  const progress = t('tutorial.progress', { step: index + 1, total: STEPS.length });
  return (
    <dialog
      ref={dialog}
      class="sheet tutorial"
      aria-labelledby="tutorial-title"
      aria-describedby="tutorial-text"
      onCancel={markTutorialSeen}
      onClose={() => {
        markTutorialSeen();
        onClose();
      }}
    >
      <div class="tutorial-head">
        {/* o leitor de tela ouve o progresso junto com o passo novo, na região viva abaixo */}
        <p class="hint" aria-hidden="true">
          {progress}
        </p>
        <button type="button" class="btn quiet" onClick={close}>
          {t('tutorial.skip')}
        </button>
      </div>
      <div class="tutorial-bar" aria-hidden="true">
        {Array.from({ length: STEPS.length }, (_, i) => (
          <span key={i} class={i <= index ? 'on' : undefined} />
        ))}
      </div>
      {/* rola em tela baixa; os botões ficam parados embaixo */}
      <div class="tutorial-scroll" ref={body} tabIndex={0} role="region" aria-label={t('tutorial.content')}>
        <div class="tutorial-text" aria-live="polite" aria-atomic="true">
          <span class="sr-only">{progress}</span>
          <h2 id="tutorial-title">{t(current.title)}</h2>
          <div id="tutorial-text">
            {current.text.map((key) => (
              <p key={key}>{t(key)}</p>
            ))}
            {warn && <p class="warn">{t('install.invite.ios')}</p>}
          </div>
        </div>
        <TutorialPreview name={current.preview} />
      </div>
      <div class={last ? 'tutorial-actions last' : 'tutorial-actions'}>
        <button type="button" class={index === 0 ? 'btn hidden' : 'btn'} onClick={back}>
          {t('tutorial.back')}
        </button>
        {last && installFirst && (
          <button type="button" class="btn" onClick={first}>
            {firstLabel}
          </button>
        )}
        <button
          ref={next}
          type="button"
          class="btn primary"
          onClick={!last ? () => setIndex(index + 1) : installFirst ? () => go('#/instalar') : first}
        >
          {!last ? t('tutorial.next') : installFirst ? t('install.title') : firstLabel}
        </button>
      </div>
    </dialog>
  );
}
