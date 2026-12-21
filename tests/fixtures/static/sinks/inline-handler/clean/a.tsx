export const a = (fn: () => void) => <button onClick={fn}>Apagar</button>;
export const b = (el: HTMLElement, fn: () => void) => el.addEventListener('click', fn);
