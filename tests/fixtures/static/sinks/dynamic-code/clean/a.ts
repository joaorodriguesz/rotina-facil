// eval, new Function e setTimeout('x') em comentário não contam.
export const medieval = 'retrieval';
export const a = (fn: () => void) => setTimeout(fn, 10);
export const b = (fn: () => void) => setInterval(() => fn(), 10);
export const msg = 'não use eval(x) nem new Function';
