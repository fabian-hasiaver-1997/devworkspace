import { DatabaseManager } from "./database/DatabaseManager";
import { AppConfig } from "../src/types";

export async function initDb(config?: AppConfig) {
  await DatabaseManager.getInstance().init(config);
}

export function isDbConnected(): boolean {
  return DatabaseManager.getInstance().isConnected();
}

export async function testDbConnection(config: Partial<AppConfig>): Promise<{ success: boolean; message: string; version?: string }> {
  const provider = config.dbProvider || "sqlite";
  return DatabaseManager.getInstance().testConnection(provider, {
    host: config.dbHost,
    port: config.dbPort,
    user: config.dbUser,
    password: config.dbPassword,
    database: config.dbName,
    filePath: "server-sqlite.db"
  });
}

export function getPool(): any {
  const adapter = DatabaseManager.getInstance().getAdapter();
  if (!adapter) {
    throw new Error("Base de datos no inicializada.");
  }
  return adapter;
}
