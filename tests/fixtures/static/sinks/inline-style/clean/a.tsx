export const a = (on: boolean) => <div class={on ? 'cell cell--on' : 'cell'} />;
export function b(el: HTMLElement, h: number) { el.style.setProperty('--h', String(h)); }
export const style = 'estilo é só um nome aqui';
