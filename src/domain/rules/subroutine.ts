// Subrotina: lista de checagem por tipo de rotina (T-050; RF-25, RN-77, RN-78, RN-83, RN-84; I-08). Funções puras.
// Item só tem texto, posição e estado feito: sem duração, cronômetro nem semana (nada aqui reinicia na virada de semana).
import { LIMITS } from '../limits';
import type { DataError } from '../model/data-error';
import type { ChecklistItem, Id, Timestamp } from '../model/types';
import { err, ok } from '../result';
import type { Result } from '../result';
import { textProblem } from '../text';

/** Itens de um tipo na ordem da pessoa (RN-84); o `id` desempata posições repetidas (dados importados). */
export function itemsOfType(items: readonly ChecklistItem[], typeId: Id): readonly ChecklistItem[] {
  return items.filter((i) => i.typeId === typeId).sort((a, b) => a.position - b.position || a.id - b.id);
}

/** O texto como será gravado (espaços colapsados, NFC, aparado), de 1 a 80 pontos de código; o erro aponta o campo `text`. */
export function checkItemText(raw: string): Result<string, DataError> {
  const text = raw.replace(/\s+/g, ' ').normalize('NFC').trim();
  const problem = textProblem(text, 1, LIMITS.checklistTextMax);
  return problem === null ? ok(text) : err({ code: 'INVALID_RECORD', issues: [{ code: problem, path: 'text' }] });
}

/** Quantos itens a mais cabem no tipo sem passar de 30 (RN-77): `LIMIT_REACHED` com os números, nada é descartado. */
export function checkItemRoom(items: readonly ChecklistItem[], typeId: Id, adding: number): Result<true, DataError> {
  const count = items.filter((i) => i.typeId === typeId).length;
  const max = LIMITS.checklistItemsPerTypeMax;
  if (count + adding <= max) return ok(true);
  return err({ code: 'LIMIT_REACHED', key: typeId, details: { count, adding, max } });
}

/**
 * Remover tipo (D-49): os itens de `from` vão para o fim de `to`, na mesma ordem relativa, e o destino fica 1..n.
 * Devolve só os registros que mudam (vazio se `from` não tem itens). Os movidos ganham `updatedAt = max(now, anterior)`;
 * item do destino que só é renumerado também. Quem chama confere antes o limite (`checkItemRoom`).
 */
export function moveItemsToType(items: readonly ChecklistItem[], from: Id, to: Id, now: Timestamp): readonly ChecklistItem[] {
  const moving = itemsOfType(items, from);
  if (moving.length === 0) return [];
  return [...itemsOfType(items, to), ...moving].flatMap((item, i) =>
    item.typeId === to && item.position === i + 1
      ? []
      : [{ ...item, typeId: to, position: i + 1, updatedAt: Math.max(now, item.updatedAt) }],
  );
}
