// innerHTML, outerHTML e document.write aparecem só em comentário e em texto: não contam.
const aviso = 'nunca use innerHTML nem eval(x)';
export function a(el: HTMLElement, name: string) {
  el.textContent = name;
  const node = document.createTextNode(`${name} (innerHTML)`);
  el.append(node);
}
export const b = (name: string) => <p>{name}</p>;
export { aviso };
export const c = () => <iframe title="sem srcdoc" />;
