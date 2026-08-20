export type DbEngineType = "mysql" | "mariadb" | "postgres" | "sqlite";

export interface QueryResult {
  affectedRows: number;
  insertId?: number | string;
}

export interface DbConnectionInfo {
  host?: string;
  port?: number | string;
  database?: string;
  user?: string;
  password?: string;
  ssl?: boolean;
  filePath?: string;
}

export interface HealthCheckResult {
  connected: boolean;
  engine: DbEngineType;
  version: string;
  migrationStatus: string;
  databaseName?: string;
  error?: string;
}

export interface DatabaseAdapter {
  getEngineType(): DbEngineType;
  connect(): Promise<void>;
  disconnect(): Promise<void>;
  query<T = any>(sql: string, params?: any[]): Promise<T[]>;
  execute(sql: string, params?: any[]): Promise<QueryResult>;
  transaction<T>(cb: (adapter: DatabaseAdapter) => Promise<T>): Promise<T>;
  beginTransaction(): Promise<void>;
  commit(): Promise<void>;
  rollback(): Promise<void>;
  migrate(): Promise<void>;
  healthCheck(): Promise<HealthCheckResult>;
  isConnected(): boolean;
}
