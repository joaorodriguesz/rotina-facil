// T-066: formulário com algo sem salvar segura a troca de versão (app/update.ts).
import { useLayoutEffect } from 'preact/hooks';
import { markUnsaved } from '../app/update';

export function useUnsaved(unsaved: boolean): void {
  useLayoutEffect(() => (unsaved ? markUnsaved() : undefined), [unsaved]);
}
