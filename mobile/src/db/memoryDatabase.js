// For tests only: a real SQLite database kept in memory (from the sql.js package), with the
// same functions the app uses on expo-sqlite's database. Tests run the app's own database
// code against it, so they check real SQLite rules, not imitations.
import initSqlJs from "sql.js";

export async function openMemoryDatabase() {
  const SQL = await initSqlJs();
  const sqlite = new SQL.Database();

  function rows(sql, params = []) {
    const statement = sqlite.prepare(sql);
    statement.bind(params);
    const result = [];
    while (statement.step()) result.push(statement.getAsObject());
    statement.free();
    return result;
  }

  return {
    async execAsync(sql) {
      sqlite.exec(sql);
    },
    async runAsync(sql, params = []) {
      sqlite.run(sql, params);
      return { changes: sqlite.getRowsModified() };
    },
    async getFirstAsync(sql, params = []) {
      return rows(sql, params)[0] ?? null;
    },
    async getAllAsync(sql, params = []) {
      return rows(sql, params);
    },
    async withTransactionAsync(work) {
      sqlite.exec("BEGIN");
      try {
        await work();
        sqlite.exec("COMMIT");
      } catch (error) {
        sqlite.exec("ROLLBACK");
        throw error;
      }
    },
  };
}
