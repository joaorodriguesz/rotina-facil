const LABELS = { a: 'Salvar' } as const;
export const A = ({ k }: { k: 'a' }) => <p>{LABELS[k]}</p>;
