// Mini tutorial (T-096; D-81): diálogo modal (foco preso, Esc fecha). Fechar de qualquer jeito conta como visto.
// A guarda de toque duplo só é armada ao abrir e ao fechar, não a cada passo: "Próximo" fica no mesmo lugar e
// toques seguidos têm de valer.
import { useEffect, useRef, useState } from 'preact/hooks';
import { markTutorialSeen } from '../../app/tutorial';
import { t, type MessageKey } from '../i18n/pt-BR';
import { useTapGuard } from '../tap-guard';

const STEPS: readonly { readonly title: MessageKey; readonly text: readonly MessageKey[] }[] = [
  { title: 'tutorial.add.title', text: ['tutorial.add.fixed', 'tutorial.add.activity'] },
  { title: 'tutorial.week.title', text: ['tutorial.week.build', 'tutorial.week.adjust'] },
  { title: 'tutorial.day.title', text: ['tutorial.day.home', 'tutorial.day.line'] },
  { title: 'tutorial.device.title', text: ['tutorial.device.data', 'tutorial.device.install'] },
];

export function Tutorial({ onClose }: { onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const next = useRef<HTMLButtonElement>(null);
  const [index, setIndex] = useState(0);
  const step = STEPS[index]!;
  const last = index === STEPS.length - 1;
  useTapGuard('tutorial');
  useEffect(() => {
    dialog.current?.showModal();
    next.current?.focus();
  }, []);
  // O evento `close` só chega depois de o diálogo já ter sumido: a marca é gravada antes de fechar (botões) e no
  // `cancel` (Esc e "voltar" do Android); `onClose` cobre qualquer outro caminho.
  const close = () => {
    markTutorialSeen();
    dialog.current?.close();
  };
  const back = () => {
    setIndex(index - 1);
    // no primeiro passo "Voltar" some: o foco não pode se perder
    if (index === 1) next.current?.focus();
  };
  return (
    <dialog
      ref={dialog}
      class="sheet"
      aria-labelledby="tutorial-title"
      aria-describedby="tutorial-text"
      onCancel={markTutorialSeen}
      onClose={() => {
        markTutorialSeen();
        onClose();
      }}
    >
      <div class="tutorial-head">
        <p class="hint">{t('tutorial.progress', { step: index + 1, total: STEPS.length })}</p>
        <button type="button" class="btn quiet" onClick={close}>
          {t('tutorial.skip')}
        </button>
      </div>
      <div class="tutorial-text" aria-live="polite">
        <h2 id="tutorial-title">{t(step.title)}</h2>
        <div id="tutorial-text">
          {step.text.map((key) => (
            <p key={key}>{t(key)}</p>
          ))}
        </div>
      </div>
      <div class="tutorial-actions">
        <button type="button" class={index === 0 ? 'btn hidden' : 'btn'} onClick={back}>
          {t('tutorial.back')}
        </button>
        <button ref={next} type="button" class="btn primary" onClick={last ? close : () => setIndex(index + 1)}>
          {t(last ? 'tutorial.done' : 'tutorial.next')}
        </button>
      </div>
    </dialog>
  );
}
