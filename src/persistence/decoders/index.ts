// Decodificadores (T-017): dono da leitura de registros do banco e o mesmo código de campo que o validador de T-055 usará.
export type { Decoded } from './entities';
export {
  checkPairs,
  decodeActivity,
  decodeChecklistItem,
  decodeFixedItem,
  decodeMeta,
  decodeRoutineType,
  decodeTask,
  decodeWeek,
} from './entities';
export { decodeDevice, decodeReminderMarks, decodeSettings, decodeUsage } from './settings';
