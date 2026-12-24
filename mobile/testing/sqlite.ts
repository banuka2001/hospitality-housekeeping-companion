// Exercise real SQLite constraints and SQL in Jest. Android covers Expo's native bridge.
jest.mock('expo-sqlite', () => {
  const { DatabaseSync } = require('node:sqlite');
  const db = new DatabaseSync(':memory:');
  return {
    openDatabaseSync: () => ({
      execSync: (sql: string) => db.exec(sql),
      runSync: (sql: string, args: unknown[] = []) => db.prepare(sql).run(...args),
      getAllSync: (sql: string, args: unknown[]) => db.prepare(sql).all(...args),
      getFirstSync: (sql: string, args: unknown[]) => db.prepare(sql).get(...args),
      withTransactionSync: (work: () => void) => {
        db.exec('BEGIN');
        try {
          work();
          db.exec('COMMIT');
        } catch (error) {
          db.exec('ROLLBACK');
          throw error;
        }
      },
    }),
  };
});
