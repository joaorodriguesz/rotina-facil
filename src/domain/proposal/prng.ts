// PRNG simples com semente (T-025; D-44, RN-21, RN-27). Mulberry32: só aritmética de inteiros de 32 bits,
// sem `Math.random`. A proposta usa o desempate `s mod m` de RN-27 e não depende dele; este gerador existe para
// quem precisa de sequência reproduzível a partir de uma semente (ex.: entradas de teste).

/** Devolve uma função que gera inteiros em [0, n) de forma reproduzível para a mesma semente. */
export function createPrng(seed: number): (n: number) => number {
  let a = seed >>> 0;
  return (n: number): number => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    const r = ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    return Math.floor(r * n);
  };
}
