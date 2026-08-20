import pg from "pg";
import { DatabaseAdapter, DbConnectionInfo, DbEngineType, HealthCheckResult, QueryResult } from "../../DatabaseAdapter";

export class PostgresAdapter implements DatabaseAdapter {
  private pool: pg.Pool | null = null;
  private connectionInfo: DbConnectionInfo;
  private connected = false;

  constructor(info: DbConnectionInfo) {
    this.connectionInfo = info;
  }

  getEngineType(): DbEngineType {
    return "postgres";
  }

  isConnected(): boolean {
    return this.connected;
  }

  private convertPlaceholders(sql: string): string {
    if (sql.includes("$1")) return sql; // Already using $1 format
    let paramIndex = 1;
    return sql.replace(/\?/g, () => `$${paramIndex++}`);
  }

  async connect(): Promise<void> {
    const host = this.connectionInfo.host || "localhost";
    const port = parseInt(String(this.connectionInfo.port || "5432"), 10);
    const user = this.connectionInfo.user || "postgres";
    const password = this.connectionInfo.password || "";
    const database = this.connectionInfo.database || "devworkspace";

    // Attempt to auto-create database if admin permissions exist
    try {
      const sysClient = new pg.Client({
        host,
        port,
        user,
        password,
        database: "postgres",
        ssl: this.connectionInfo.ssl ? { rejectUnauthorized: false } : undefined,
        connectionTimeoutMillis: 3000
      });
      await sysClient.connect();
      const checkRes = await sysClient.query("SELECT 1 FROM pg_database WHERE datname = $1", [database]);
      if (checkRes.rowCount === 0) {
        await sysClient.query(`CREATE DATABASE "${database}"`);
      }
      await sysClient.end();
    } catch (err: any) {
      console.warn(`[PostgresAdapter] Could not check/create PostgreSQL database '${database}':`, err.message);
    }

    this.pool = new pg.Pool({
      host,
      port,
      user,
      password,
      database,
      ssl: this.connectionInfo.ssl ? { rejectUnauthorized: false } : undefined,
      max: 10,
      idleTimeoutMillis: 30000,
      connectionTimeoutMillis: 5000
    });

    const client = await this.pool.connect();
    client.release();
    this.connected = true;
    console.log(`[PostgresAdapter] Connected to PostgreSQL database '${database}' on ${host}:${port}`);
  }

  async disconnect(): Promise<void> {
    if (this.pool) {
      await this.pool.end();
      this.pool = null;
      this.connected = false;
      console.log("[PostgresAdapter] Pool ended.");
    }
  }

  async query<T = any>(sql: string, params: any[] = []): Promise<T[]> {
    if (!this.pool) throw new Error("PostgreSQL Adapter not connected.");
    const pgSql = this.convertPlaceholders(sql);
    const res = await this.pool.query(pgSql, params);
    return res.rows as T[];
  }

  async execute(sql: string, params: any[] = []): Promise<QueryResult> {
    if (!this.pool) throw new Error("PostgreSQL Adapter not connected.");
    const pgSql = this.convertPlaceholders(sql);
    const res = await this.pool.query(pgSql, params);
    return {
      affectedRows: res.rowCount || 0,
      insertId: res.rows?.[0]?.id
    };
  }

  async transaction<T>(cb: (adapter: DatabaseAdapter) => Promise<T>): Promise<T> {
    if (!this.pool) throw new Error("PostgreSQL Adapter not connected.");
    const client = await this.pool.connect();

    const txAdapter: DatabaseAdapter = {
      getEngineType: () => "postgres",
      connect: async () => {},
      disconnect: async () => {},
      query: async <U = any>(sql: string, params: any[] = []) => {
        const pgSql = this.convertPlaceholders(sql);
        const res = await client.query(pgSql, params);
        return res.rows as U[];
      },
      execute: async (sql: string, params: any[] = []) => {
        const pgSql = this.convertPlaceholders(sql);
        const res = await client.query(pgSql, params);
        return { affectedRows: res.rowCount || 0, insertId: res.rows?.[0]?.id };
      },
      transaction: async (nestedCb) => nestedCb(txAdapter),
      beginTransaction: async () => { await client.query("BEGIN"); },
      commit: async () => { await client.query("COMMIT"); },
      rollback: async () => { await client.query("ROLLBACK"); },
      migrate: async () => {},
      healthCheck: () => this.healthCheck(),
      isConnected: () => true
    };

    try {
      await client.query("BEGIN");
      const result = await cb(txAdapter);
      await client.query("COMMIT");
      return result;
    } catch (err) {
      await client.query("ROLLBACK");
      throw err;
    } finally {
      client.release();
    }
  }

  async beginTransaction(): Promise<void> {
    await this.query("BEGIN");
  }

  async commit(): Promise<void> {
    await this.query("COMMIT");
  }

  async rollback(): Promise<void> {
    await this.query("ROLLBACK");
  }

  async migrate(): Promise<void> {}

  async healthCheck(): Promise<HealthCheckResult> {
    try {
      if (!this.pool) {
        return {
          connected: false,
          engine: "postgres",
          version: "N/A",
          migrationStatus: "Disconnected",
          error: "Not connected to PostgreSQL pool"
        };
      }
      const rows = await this.query<{ version: string }>("SELECT version() as version");
      const ver = rows[0]?.version || "PostgreSQL 17.x";
      return {
        connected: true,
        engine: "postgres",
        version: ver.split(" ")[0] + " " + (ver.split(" ")[1] || ""),
        migrationStatus: "Up to date",
        databaseName: this.connectionInfo.database || "devworkspace"
      };
    } catch (err: any) {
      return {
        connected: false,
        engine: "postgres",
        version: "N/A",
        migrationStatus: "Error",
        error: err.message
      };
    }
  }
}
