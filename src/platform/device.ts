// Que aparelho é este (T-062; RN-76), só para escolher um texto de aviso. Nada é guardado nem enviado.

/** iPhone ou iPad. O iPad recente se apresenta como Mac: distingue-se pela tela de toque. */
export function isIos(nav: Partial<Pick<Navigator, 'userAgent' | 'maxTouchPoints'>> | undefined = globalThis.navigator): boolean {
  const agent = nav?.userAgent ?? '';
  return /iPhone|iPad|iPod/.test(agent) || (/Macintosh/.test(agent) && (nav?.maxTouchPoints ?? 0) > 1);
}
