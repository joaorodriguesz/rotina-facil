import { useEffect, useState } from 'preact/hooks';
import { install, type InstallState } from '../app/install';

export function useInstall(): InstallState {
  const [state, setState] = useState(install.state);
  useEffect(() => {
    const unsubscribe = install.subscribe(() => setState(install.state()));
    setState(install.state()); // pode ter mudado antes da assinatura
    return unsubscribe;
  }, []);
  return state;
}
