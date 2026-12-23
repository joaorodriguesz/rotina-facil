// Casos de uso dos tipos de rotina (T-019; RN-12, RN-40..42, D-19, D-49; D-25, RF-17, RN-64). Sem tela.
// Estado `S` = `TypesState` (tipos, fixos, atividades, tarefas, subrotina e lembretes). Cada `run` é UMA transação e devolve o estado lido do banco
// na mesma transação (o banco é a fonte da verdade; o `state` recebido só serve de `before` do inverso).
// Critério de T-016 (desfazer não é retrofit): todo caso de uso aqui tem `inverse` e `adjustDelta`. Tipo não conta como ajuste
// (D-25: editar fixo/tipo = 0), logo `adjustDelta` é 0 e o inverso devolve `0 - 0` (nunca `-0`).
// O `run` não chama `store.execute` da mesma store: o `execute` é serializado e aguardá-lo de dentro do `run` travaria a fila.
// O inverso é "restaurar o estado anterior" (`restoreTypesState`): restaura registro a registro, com os mesmos carimbos.
import type { UseCase } from '../use-case';
import type { DataError } from '../../domain/model/data-error';
import type { ColorId, IconId } from '../../domain/model/type-catalog';
import type { Id, TimeWindow } from '../../domain/model/types';
import type { NewTypeInput, TypePatch } from '../../domain/rules/routine-types';
import type { Result } from '../../domain/result';
import { createType, removeType, restoreTypesState, updateType } from '../../persistence/repositories/types-repository';
import type { ItemMove, TypesState, WeekTypeRef } from '../../persistence/repositories/types-repository';
import type { DataDb } from '../../persistence/db';
import type { Clock } from '../../platform/clock';

export interface TypesDeps {
  readonly db: DataDb;
  readonly clock: Clock;
}

/** Falha de um caso de uso de tipos: carrega o `DataError` (só códigos, sem dado pessoal). A UI traduz o código em frase. */
export class TypeUseCaseError extends Error {
  readonly error: DataError;
  constructor(error: DataError) {
    super(error.code);
    this.name = 'TypeUseCaseError';
    this.error = error;
  }
}

/** Tipos não contam como ajuste da proposta (D-25, RN-28). */
const ADJUST_DELTA = 0;

async function settle(result: Promise<Result<TypesState, DataError>>): Promise<TypesState> {
  const r = await result;
  if (!r.ok) throw new TypeUseCaseError(r.error);
  return r.value;
}

/**
 * Inverso de todos os casos de uso de tipos: volta ao estado `before`. O inverso do inverso é refazer.
 * `weekRefs` são as cópias de semana que o passo reatribuiu (D-49) e `itemMoves` os itens de subrotina que ele moveu;
 * as listas são lidas só quando o inverso roda.
 */
export function restoreTypes(
  deps: TypesDeps,
  before: TypesState,
  weekRefs: readonly WeekTypeRef[] = [],
  itemMoves: readonly ItemMove[] = [],
): UseCase<TypesState> {
  let replaced: WeekTypeRef[] = []; // uma lista por execução (a store chama `inverse` antes de `run`)
  let moved: ItemMove[] = [];
  return {
    name: 'types.restore',
    adjustDelta: 0 - ADJUST_DELTA,
    run: () => settle(restoreTypesState(deps.db, before, weekRefs, replaced, itemMoves, moved)),
    inverse: (current) => restoreTypes(deps, current, (replaced = []), (moved = [])),
  };
}

/** Cria um tipo (RN-41): até 10, nome único sem diferenciar caixa, até 30 caracteres. */
export function createTypeUseCase(deps: TypesDeps, input: NewTypeInput): UseCase<TypesState> {
  return {
    name: 'types.create',
    adjustDelta: ADJUST_DELTA,
    run: () => settle(createType(deps.db, input, deps.clock.nowSeconds())),
    inverse: (before) => restoreTypes(deps, before),
  };
}

/** Edita nome, cor, ícone e/ou janelas de um tipo (RN-41, RN-12). */
export function updateTypeUseCase(deps: TypesDeps, id: Id, patch: TypePatch): UseCase<TypesState> {
  return {
    name: 'types.update',
    adjustDelta: ADJUST_DELTA,
    run: () => settle(updateType(deps.db, id, patch, deps.clock.nowSeconds())),
    inverse: (before) => restoreTypes(deps, before),
  };
}

export const renameType = (deps: TypesDeps, id: Id, name: string): UseCase<TypesState> => updateTypeUseCase(deps, id, { name });
export const setTypeWindows = (deps: TypesDeps, id: Id, windows: readonly TimeWindow[]): UseCase<TypesState> =>
  updateTypeUseCase(deps, id, { windows });
export const setTypeAppearance = (deps: TypesDeps, id: Id, colorId: ColorId, iconId: IconId): UseCase<TypesState> =>
  updateTypeUseCase(deps, id, { colorId, iconId });

/**
 * Remove um tipo (RN-42): "Outros" é protegido; em uso exige `destinationId` e reatribui fixos, atividades e tarefas (T-046 não precisa tratar remoção
 * de tipo); leva os itens da subrotina para o fim do destino e recusa (`LIMIT_REACHED`) se passaria de 30 (T-050); reatribui também as cópias de fixo das semanas, inclusive passadas (D-49), e tira o lembrete do tipo removido.
 * Premissa do inverso (RF-17): o desfazer vale em ordem inversa (pilha); fora de ordem, `restoreTypes` poderia apagar tipo ainda usado.
 */
export function removeTypeUseCase(deps: TypesDeps, id: Id, destinationId?: Id): UseCase<TypesState> {
  let replaced: WeekTypeRef[] = [];
  let moved: ItemMove[] = [];
  return {
    name: 'types.remove',
    adjustDelta: ADJUST_DELTA,
    run: () => settle(removeType(deps.db, id, destinationId, deps.clock.nowSeconds(), replaced, moved)),
    inverse: (before) => restoreTypes(deps, before, (replaced = []), (moved = [])),
  };
}
