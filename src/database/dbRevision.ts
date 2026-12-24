// Lightweight revision counter so tab screens skip redundant SQLite reloads
// on focus when no underlying financial data has changed.
let dbRevision = 0;

export const getDbRevision = (): number => dbRevision;

export const bumpDbRevision = (): void => {
  dbRevision += 1;
};
