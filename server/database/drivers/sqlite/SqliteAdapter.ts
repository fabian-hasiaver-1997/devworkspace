import sqlite3 from "sqlite3";
import fs from "fs";
import path from "path";
import { DatabaseAdapter, DbConnectionInfo, DbEngineType, HealthCheckResult, QueryResult } from "../../DatabaseAdapter";

export class SqliteAdapter implements DatabaseAdapter {
  private db: sqlite3.Database | null = null;
  private connectionInfo: DbConnectionInfo;
  private connected = false;

  constructor(info: DbConnectionInfo) {
    this.connectionInfo = info;
  }

  getEngineType(): DbEngineType {
    return "sqlite";
  }

  isConnected(): boolean {
    return this.connected;
  }

  async connect(): Promise<void> {
    const dbPath = this.connectionInfo.filePath || path.join(process.cwd(), "server-sqlite.db");
    const dir = path.dirname(dbPath);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }

    return new Promise((resolve, reject) => {
      this.db = new sqlite3.Database(dbPath, (err) => {
        if (err) {
          this.connected = false;
          console.error(`[SqliteAdapter] Failed to open SQLite database at ${dbPath}:`, err.message);
          return reject(err);
        }
        this.connected = true;
        console.log(`[SqliteAdapter] Connected to SQLite database at ${dbPath}`);
        // Enable foreign keys
        this.db.run("PRAGMA foreign_keys = ON;", () => resolve());
      });
    });
  }

  async disconnect(): Promise<void> {
    if (this.db) {
      return new Promise((resolve, reject) => {
        this.db?.close((err) => {
          if (err) return reject(err);
          this.db = null;
          this.connected = false;
          console.log("[SqliteAdapter] Database closed.");
          resolve();
        });
      });
    }
  }

  async query<T = any>(sql: string, params: any[] = []): Promise<T[]> {
    if (!this.db) throw new Error("SQLite Adapter not connected.");
    return new Promise((resolve, reject) => {
      this.db!.all(sql, params, (err, rows) => {
        if (err) return reject(err);
        resolve((rows || []) as T[]);
      });
    });
  }

  async execute(sql: string, params: any[] = []): Promise<QueryResult> {
    if (!this.db) throw new Error("SQLite Adapter not connected.");
    return new Promise((resolve, reject) => {
      this.db!.run(sql, params, function(err) {
        if (err) return reject(err);
        resolve({
          affectedRows: this.changes || 0,
          insertId: this.lastID
        });
      });
    });
  }

  async transaction<T>(cb: (adapter: DatabaseAdapter) => Promise<T>): Promise<T> {
    if (!this.db) throw new Error("SQLite Adapter not connected.");
    await this.execute("BEGIN TRANSACTION");
    try {
      const res = await cb(this);
      await this.execute("COMMIT");
      return res;
    } catch (err) {
      await this.execute("ROLLBACK");
      throw err;
    }
  }

  async beginTransaction(): Promise<void> {
    await this.execute("BEGIN TRANSACTION");
  }

  async commit(): Promise<void> {
    await this.execute("COMMIT");
  }

  async rollback(): Promise<void> {
    await this.execute("ROLLBACK");
  }

  async migrate(): Promise<void> {}

  async healthCheck(): Promise<HealthCheckResult> {
    try {
      if (!this.db) {
        return {
          connected: false,
          engine: "sqlite",
          version: "N/A",
          migrationStatus: "Disconnected",
          error: "Not connected to SQLite file"
        };
      }
      const rows = await this.query<{ ver: string }>("SELECT sqlite_version() as ver");
      const ver = rows[0]?.ver || "SQLite 3.x";
      return {
        connected: true,
        engine: "sqlite",
        version: `SQLite ${ver}`,
        migrationStatus: "Up to date",
        databaseName: path.basename(this.connectionInfo.filePath || "server-sqlite.db")
      };
    } catch (err: any) {
      return {
        connected: false,
        engine: "sqlite",
        version: "N/A",
        migrationStatus: "Error",
        error: err.message
      };
    }
  }
}
