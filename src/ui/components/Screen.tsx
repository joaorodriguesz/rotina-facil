import type { ComponentChildren } from 'preact';

/** Moldura de uma tela: título e conteúdo. */
export function Screen({ title, children }: { title: string; children: ComponentChildren }) {
  return (
    <>
      <header class="top">
        <h1 tabIndex={-1}>{title}</h1>
      </header>
      <main>{children}</main>
    </>
  );
}
