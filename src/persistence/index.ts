// Camada persistence (T-017): banco, decodificadores, nomes de armazenamento e mensagens do canal.
export { EMPTY_COUNTERS, mapIdbError, openDb, runTransaction } from './db';
export type { CountedStore, DataDb, StoreRecords, Tx, UpgradePlan } from './db';
export * from './decoders';
export * from './storage-keys';
export * from './channel';
export * from './repositories';
export * from './exchange';
export * from './backup';
export * from './migration';
export * from './raw-dump';
