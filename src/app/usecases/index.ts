// Casos de uso do app (T-019 em diante).
export {
  createTypeUseCase,
  removeTypeUseCase,
  renameType,
  restoreTypes,
  setTypeAppearance,
  setTypeWindows,
  TypeUseCaseError,
  updateTypeUseCase,
} from './types-use-cases';
export type { TypesDeps } from './types-use-cases';
export { confirmReview, restoreItems, ReviewUseCaseError } from './review-use-cases';
export type { ItemsState, ReviewDeps, ReviewedItem } from './review-use-cases';
