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
export {
  addSessionUseCase,
  assessSessionPlacement,
  changeDurationUseCase,
  emptyWeekPlan,
  moveSessionUseCase,
  removeSessionUseCase,
  reproposeUseCase,
  restoreWeek,
  setSessionLocked,
  WeekUseCaseError,
} from './week-use-cases';
export type { ManualOptions, PlacementTarget, StepResult, WeekDeps, WeekErrorCode, WeekPlan } from './week-use-cases';
export { buildWeekUseCase } from './week-use-cases';
export {
  acceptWeek,
  addSavedSession,
  buildSavedWeek,
  changeSavedDuration,
  loadWeek,
  lockSavedSession,
  moveSavedSession,
  removeSavedSession,
  reproposeSavedWeek,
} from './saved-week-use-cases';
export type { SavedWeekDeps, WeekState } from './saved-week-use-cases';
export {
  loadManageState,
  removeActivityUseCase,
  removeFixedOccurrenceUseCase,
  removeFixedUseCase,
  restoreManaged,
  updateActivityUseCase,
  updateFixedUseCase,
} from './item-use-cases';
export type { ItemDeps, ManageState } from './item-use-cases';
