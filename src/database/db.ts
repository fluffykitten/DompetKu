import * as SQLite from 'expo-sqlite';

let dbPromise: Promise<SQLite.SQLiteDatabase> | null = null;
let txDepth = 0;

export const getDb = async (): Promise<SQLite.SQLiteDatabase> => {
  if (!dbPromise) {
    dbPromise = (async () => {
      const db = await SQLite.openDatabaseAsync('dompetku.db');
      await db.execAsync('PRAGMA foreign_keys = ON;');
      await db.execAsync('PRAGMA journal_mode = WAL;');
      await db.execAsync('PRAGMA synchronous = NORMAL;');
      await db.execAsync('PRAGMA temp_store = MEMORY;');
      return db;
    })().catch((err) => {
      dbPromise = null;
      throw err;
    });
  }
  return dbPromise;
};

// Re-entrant transaction wrapper using SAVEPOINT for nested calls
export const withTransaction = async <T>(fn: () => Promise<T>): Promise<T> => {
  const db = await getDb();
  const isRoot = txDepth === 0;
  const savepoint = `sp_${txDepth}`;
  txDepth += 1;

  try {
    if (isRoot) {
      await db.execAsync('BEGIN TRANSACTION;');
    } else {
      await db.execAsync(`SAVEPOINT ${savepoint};`);
    }

    const result = await fn();

    if (isRoot) {
      await db.execAsync('COMMIT;');
    } else {
      await db.execAsync(`RELEASE SAVEPOINT ${savepoint};`);
    }
    return result;
  } catch (err) {
    try {
      if (isRoot) {
        await db.execAsync('ROLLBACK;');
      } else {
        await db.execAsync(`ROLLBACK TO SAVEPOINT ${savepoint};`);
        await db.execAsync(`RELEASE SAVEPOINT ${savepoint};`);
      }
    } catch (rollbackErr) {
      console.warn('Transaction rollback error:', rollbackErr);
    }
    throw err;
  } finally {
    txDepth -= 1;
  }
};

// Types for SQLite results
export type RunResult = SQLite.SQLiteRunResult;
export type QueryResult<T> = T[];

export const executeSql = async (
  sqlStatement: string,
  args?: any[] | Record<string, any>
): Promise<RunResult> => {
  const db = await getDb();
  return await db.runAsync(sqlStatement, args || []);
};

export const fetchAll = async <T>(
  sqlStatement: string,
  args?: any[] | Record<string, any>
): Promise<T[]> => {
  const db = await getDb();
  return await db.getAllAsync<T>(sqlStatement, args || []);
};

export const fetchOne = async <T>(
  sqlStatement: string,
  args?: any[] | Record<string, any>
): Promise<T | null> => {
  const db = await getDb();
  return await db.getFirstAsync<T>(sqlStatement, args || []);
};
