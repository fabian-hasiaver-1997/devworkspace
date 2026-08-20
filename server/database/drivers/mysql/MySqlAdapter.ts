import mysql from "mysql2/promise";
import { DatabaseAdapter, DbConnectionInfo, DbEngineType, HealthCheckResult, QueryResult } from "../../DatabaseAdapter";

export class MySqlAdapter implements DatabaseAdapter {
  protected pool: mysql.Pool | null = null;
  protected connectionInfo: DbConnectionInfo;
  protected connected = false;

  constructor(info: DbConnectionInfo) {
    this.connectionInfo = info;
  }

  getEngineType(): DbEngineType {
    return "mysql";
  }

  isConnected(): boolean {
    return this.connected;
  }

  async connect(): Promise<void> {
    const host = this.connectionInfo.host || "localhost";
    const port = parseInt(String(this.connectionInfo.port || "3306"), 10);
    const user = this.connectionInfo.user || "root";
    const password = this.connectionInfo.password || "";
    const database = this.connectionInfo.database || "devworkspace";

    // First ensure DB exists
    try {
      const initConn = await mysql.createConnection({
        host,
        port,
        user,
        password,
        connectTimeout: 3000,
        ssl: this.connectionInfo.ssl ? { rejectUnauthorized: false } : undefined
      });
      await initConn.query(`CREATE DATABASE IF NOT EXISTS \`${database}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;`);
      await initConn.end();
    } catch (err: any) {
      console.warn(`[MySqlAdapter] Error creating database '${database}' if not exists:`, err.message);
    }

    this.pool = mysql.createPool({
      host,
      port,
      user,
      password,
      database,
      waitForConnections: true,
      connectionLimit: 10,
      queueLimit: 0,
      enableKeepAlive: true,
      keepAliveInitialDelay: 10000,
      ssl: this.connectionInfo.ssl ? { rejectUnauthorized: false } : undefined
    });

    // Test connection
    const conn = await this.pool.getConnection();
    conn.release();
    this.connected = true;
    console.log(`[MySqlAdapter] Connected to MySQL database '${database}' on ${host}:${port}`);
  }

  async disconnect(): Promise<void> {
    if (this.pool) {
      await this.pool.end();
      this.pool = null;
      this.connected = false;
      console.log("[MySqlAdapter] Disconnected pool.");
    }
  }

  async query<T = any>(sql: string, params: any[] = []): Promise<T[]> {
    if (!this.pool) throw new Error("MySQL Adapter not connected.");
    const [rows] = await this.pool.query(sql, params);
    return (rows || []) as T[];
  }

  async execute(sql: string, params: any[] = []): Promise<QueryResult> {
    if (!this.pool) throw new Error("MySQL Adapter not connected.");
    const [result]: any = await this.pool.execute(sql, params);
    return {
      affectedRows: result?.affectedRows || 0,
      insertId: result?.insertId
    };
  }

  async transaction<T>(cb: (adapter: DatabaseAdapter) => Promise<T>): Promise<T> {
    if (!this.pool) throw new Error("MySQL Adapter not connected.");
    const conn = await this.pool.getConnection();
    await conn.beginTransaction();

    const txAdapter: DatabaseAdapter = {
      getEngineType: () => this.getEngineType(),
      connect: async () => {},
      disconnect: async () => {},
      query: async <U = any>(sql: string, params: any[] = []) => {
        const [rows] = await conn.query(sql, params);
        return (rows || []) as U[];
      },
      execute: async (sql: string, params: any[] = []) => {
        const [result]: any = await conn.execute(sql, params);
        return { affectedRows: result?.affectedRows || 0, insertId: result?.insertId };
      },
      transaction: async (nestedCb) => nestedCb(txAdapter),
      beginTransaction: async () => {},
      commit: async () => {},
      rollback: async () => {},
      migrate: async () => {},
      healthCheck: () => this.healthCheck(),
      isConnected: () => true
    };

    try {
      const res = await cb(txAdapter);
      await conn.commit();
      return res;
    } catch (err) {
      await conn.rollback();
      throw err;
    } finally {
      conn.release();
    }
  }

  async beginTransaction(): Promise<void> {
    await this.query("START TRANSACTION");
  }

  async commit(): Promise<void> {
    await this.query("COMMIT");
  }

  async rollback(): Promise<void> {
    await this.query("ROLLBACK");
  }

  async migrate(): Promise<void> {
    // Migration handled by MigrationEngine
  }

  async healthCheck(): Promise<HealthCheckResult> {
    try {
      if (!this.pool) {
        return {
          connected: false,
          engine: this.getEngineType(),
          version: "N/A",
          migrationStatus: "Disconnected",
          error: "Not connected to MySQL pool"
        };
      }
      const rows = await this.query<{ version: string }>("SELECT VERSION() as version");
      const ver = rows[0]?.version || "MySQL 8.x";
      return {
        connected: true,
        engine: this.getEngineType(),
        version: ver,
        migrationStatus: "Up to date",
        databaseName: this.connectionInfo.database || "devworkspace"
      };
    } catch (err: any) {
      return {
        connected: false,
        engine: this.getEngineType(),
        version: "N/A",
        migrationStatus: "Error",
        error: err.message
      };
    }
  }
}
