// Arquivo para fora do app (T-058; RF-19, SEC-35): baixar, compartilhar e copiar. Só chame a partir de um toque.
// Nada é guardado nem registrado aqui.

/** Baixa pelo próprio navegador, sem rede. A URL `blob:` é o único `href` calculado aceito pelo check-sinks (ADR-0006). */
export function downloadTextFile(filename: string, text: string): void {
  const blob = new Blob([text], { type: 'application/json' });
  const link = document.createElement('a');
  link.download = filename;
  link.href = URL.createObjectURL(blob);
  const url = link.href;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60_000); // alguns navegadores leem a URL depois do clique
}

/** Vai como `.txt`: há navegadores que não compartilham `.json`. O app importa os dois. */
const shareable = (filename: string, text: string): File =>
  new File([text], filename.replace(/\.json$/, '.txt'), { type: 'text/plain' });

export function canShareFile(filename: string, text: string): boolean {
  if (typeof navigator.share !== 'function' || typeof navigator.canShare !== 'function') return false;
  return navigator.canShare({ files: [shareable(filename, text)] });
}

export async function shareTextFile(filename: string, text: string): Promise<'shared' | 'cancelled' | 'failed'> {
  try {
    await navigator.share({ files: [shareable(filename, text)] });
    return 'shared';
  } catch (e) {
    return e instanceof DOMException && e.name === 'AbortError' ? 'cancelled' : 'failed';
  }
}

/** Compartilha só texto e endereço (T-101). Sem a função no aparelho, devolve `failed`. */
export async function shareLink(data: { title: string; text: string; url: string }): Promise<'shared' | 'cancelled' | 'failed'> {
  if (typeof navigator.share !== 'function') return 'failed';
  try {
    await navigator.share(data);
    return 'shared';
  } catch (e) {
    return e instanceof DOMException && e.name === 'AbortError' ? 'cancelled' : 'failed';
  }
}

export async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}
