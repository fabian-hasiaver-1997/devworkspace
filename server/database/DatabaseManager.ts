import { DatabaseAdapter, DbConnectionInfo, DbEngineType, HealthCheckResult } from "./DatabaseAdapter";
import { MySqlAdapter } from "./drivers/mysql/MySqlAdapter";
import { MariaDbAdapter } from "./drivers/mariadb/MariaDbAdapter";
import { PostgresAdapter } from "./drivers/postgres/PostgresAdapter";
import { SqliteAdapter } from "./drivers/sqlite/SqliteAdapter";
import { MigrationEngine } from "./migrations/MigrationEngine";
import { AppConfig } from "../../src/types";
import fs from "fs";
import path from "path";

export interface DatabaseStateExport {
  config?: AppConfig;
  users: any[];
  integrations: any[];
  tasks: any[];
  branches: any[];
  messages: any[];
  auditLogs: any[];
}

export class DatabaseManager {
  private static instance: DatabaseManager | null = null;
  private activeAdapter: DatabaseAdapter | null = null;
  private currentConfig: DbConnectionInfo & { provider: DbEngineType | "json" } = {
    provider: "sqlite",
    filePath: path.join(process.cwd(), "server-sqlite.db")
  };

  private constructor() {}

  public static getInstance(): DatabaseManager {
    if (!DatabaseManager.instance) {
      DatabaseManager.instance = new DatabaseManager();
    }
    return DatabaseManager.instance;
  }

  public getAdapter(): DatabaseAdapter | null {
    return this.activeAdapter;
  }

  public isConnected(): boolean {
    return this.activeAdapter !== null && this.activeAdapter.isConnected();
  }

  public createAdapter(provider: string, info: DbConnectionInfo): DatabaseAdapter {
    const p = (provider || "sqlite").toLowerCase().trim();
    switch (p) {
      case "mysql":
        return new MySqlAdapter(info);
      case "mariadb":
        return new MariaDbAdapter(info);
      case "postgres":
      case "postgresql":
        return new PostgresAdapter(info);
      case "sqlite":
      default:
        return new SqliteAdapter(info);
    }
  }

  public async init(appConfig?: AppConfig): Promise<void> {
    const provider = (process.env.DATABASE_TYPE || appConfig?.dbProvider || "sqlite").toLowerCase().trim() as DbEngineType | "json";

    if (provider === "json") {
      console.log("[DatabaseManager] Configured for offline JSON file mode.");
      if (this.activeAdapter) {
        await this.activeAdapter.disconnect();
        this.activeAdapter = null;
      }
      return;
    }

    const info: DbConnectionInfo = {
      host: appConfig?.dbHost || process.env.DB_HOST || "localhost",
      port: appConfig?.dbPort || process.env.DB_PORT || (provider === "postgres" ? "5432" : "3306"),
      user: appConfig?.dbUser || process.env.DB_USER || (provider === "postgres" ? "postgres" : "root"),
      password: appConfig?.dbPassword ?? process.env.DB_PASSWORD ?? "",
      database: appConfig?.dbName || process.env.DB_NAME || "devworkspace",
      filePath: path.join(process.cwd(), "server-sqlite.db")
    };

    try {
      const adapter = this.createAdapter(provider, info);
      await adapter.connect();
      await MigrationEngine.runMigrations(adapter);
      
      if (this.activeAdapter) {
        await this.activeAdapter.disconnect();
      }
      this.activeAdapter = adapter;
      this.currentConfig = { provider: provider as DbEngineType, ...info };
      console.log(`[DatabaseManager] Successfully initialized database engine: ${provider.toUpperCase()}`);
    } catch (err: any) {
      console.warn(`[DatabaseManager] Could not initialize engine '${provider}': ${err.message}. Falling back to SQLite local database.`);
      const sqlitePath = path.join(process.cwd(), "server-sqlite.db");
      try {
        const sqliteAdapter = new SqliteAdapter({ filePath: sqlitePath });
        await sqliteAdapter.connect();
        await MigrationEngine.runMigrations(sqliteAdapter);
        this.activeAdapter = sqliteAdapter;
        this.currentConfig = { provider: "sqlite", filePath: sqlitePath };
      } catch (sqliteErr: any) {
        console.warn("[DatabaseManager] SQLite encountered an error, attempting auto-repair:", sqliteErr.message);
        try {
          if (fs.existsSync(sqlitePath)) {
            fs.unlinkSync(sqlitePath);
          }
          const freshAdapter = new SqliteAdapter({ filePath: sqlitePath });
          await freshAdapter.connect();
          await MigrationEngine.runMigrations(freshAdapter);
          this.activeAdapter = freshAdapter;
          this.currentConfig = { provider: "sqlite", filePath: sqlitePath };
          console.log("[DatabaseManager] Auto-repaired fresh SQLite database successfully.");
        } catch (repairErr: any) {
          console.error("[DatabaseManager] Critical: Failed to fallback to SQLite:", repairErr);
          this.activeAdapter = null;
        }
      }
    }
  }

  public async testConnection(provider: string, info: DbConnectionInfo): Promise<{ success: boolean; message: string; version?: string }> {
    const p = (provider || "sqlite").toLowerCase().trim();
    if (p === "json") {
      return { success: true, message: "Modo JSON local no requiere servidor externo." };
    }

    try {
      const testAdapter = this.createAdapter(p, info);
      await testAdapter.connect();
      const hc = await testAdapter.healthCheck();
      await testAdapter.disconnect();

      if (hc.connected) {
        return {
          success: true,
          message: `¡Conexión exitosa con ${p.toUpperCase()}! Servidor respondió correctamente.`,
          version: hc.version
        };
      } else {
        return {
          success: false,
          message: `Falló la conexión con ${p.toUpperCase()}: ${hc.error || "No se pudo conectar"}`
        };
      }
    } catch (err: any) {
      return {
        success: false,
        message: `Error al probar la conexión con ${p.toUpperCase()}: ${err.message}`
      };
    }
  }

  public async hasExistingData(): Promise<boolean> {
    if (!this.activeAdapter || !this.activeAdapter.isConnected()) return false;
    try {
      const users = await this.activeAdapter.query("SELECT COUNT(*) as count FROM users");
      const userCount = parseInt(users[0]?.count || users[0]?.COUNT || "0", 10);
      return userCount > 0;
    } catch (e) {
      return false;
    }
  }

  public async exportAllData(): Promise<DatabaseStateExport> {
    if (!this.activeAdapter || !this.activeAdapter.isConnected()) {
      return { users: [], integrations: [], tasks: [], branches: [], messages: [], auditLogs: [] };
    }
    const adapter = this.activeAdapter;
    const users = await adapter.query("SELECT * FROM users");
    const integrations = await adapter.query("SELECT * FROM integrations");
    const tasks = await adapter.query("SELECT * FROM tasks");
    const branches = await adapter.query("SELECT * FROM branches");
    const messages = await adapter.query("SELECT * FROM messages");
    const auditLogs = await adapter.query("SELECT * FROM audit_logs");
    const configs = await adapter.query("SELECT * FROM app_config WHERE id = 1");

    return {
      config: configs[0],
      users,
      integrations,
      tasks,
      branches,
      messages,
      auditLogs
    };
  }

  public async importAllData(targetAdapter: DatabaseAdapter, data: DatabaseStateExport): Promise<void> {
    await targetAdapter.transaction(async (tx) => {
      // Config
      if (data.config) {
        const c: any = data.config;
        await tx.execute("DELETE FROM app_config WHERE id = 1");
        await tx.execute(`
          INSERT INTO app_config (
            id, github_token, github_owner, github_repo, git_provider,
            gitlab_token, gitlab_owner, gitlab_repo, trello_key, trello_token,
            trello_board_id, trello_to_do_list_id, trello_in_progress_list_id, trello_done_list_id,
            leader_password, leader_name, leader_github_username, leader_avatar_url, leader_email, password_last_changed, leader_slack_username,
            db_provider, db_host, db_port, db_user, db_password, db_name, smtp_password
          ) VALUES (1, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `, [
          c.github_token || c.githubToken || "", c.github_owner || c.githubOwner || "", c.github_repo || c.githubRepo || "", c.git_provider || c.gitProvider || "github",
          c.gitlab_token || c.gitlabToken || "", c.gitlab_owner || c.gitlabOwner || "", c.gitlab_repo || c.gitlabRepo || "", c.trello_key || c.trelloKey || "", c.trello_token || c.trelloToken || "",
          c.trello_board_id || c.trelloBoardId || "", c.trello_to_do_list_id || c.trelloToDoListId || "", c.trello_in_progress_list_id || c.trelloInProgressListId || "", c.trello_done_list_id || c.trelloDoneListId || "",
          c.leader_password || c.leaderPassword || "", c.leader_name || c.leaderName || "", c.leader_github_username || c.leaderGithubUsername || "", c.leader_avatar_url || c.leaderAvatarUrl || "",
          c.leader_email || c.leaderEmail || "", c.password_last_changed || c.passwordLastChanged || "", c.leader_slack_username || c.leaderSlackUsername || "",
          c.db_provider || c.dbProvider || "sqlite", c.db_host || c.dbHost || "", c.db_port || c.dbPort || "", c.db_user || c.dbUser || "", c.db_password || c.dbPassword || "", c.db_name || c.dbName || "",
          c.smtp_password || c.smtpPassword || ""
        ]);
      }

      // Users
      for (const u of data.users) {
        await tx.execute(`
          INSERT INTO users (id, name, email, password_hash, role, avatar_url, is_approved, specialty, status, favorite_ide, created_at, updated_at)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `, [
          u.id, u.name, u.email, u.password_hash || null, u.role || "developer", u.avatar_url || null,
          u.is_approved ? 1 : 0, u.specialty || "Fullstack", u.status || "available", u.favorite_ide || "vscode",
          u.created_at || null, u.updated_at || null
        ]);
      }

      // Integrations
      for (const i of data.integrations) {
        await tx.execute(`
          INSERT INTO integrations (user_id, platform, username, token_or_key, channel_or_meta, created_at)
          VALUES (?, ?, ?, ?, ?, ?)
        `, [i.user_id, i.platform, i.username, i.token_or_key || null, i.channel_or_meta || null, i.created_at || null]);
      }

      // Tasks
      for (const t of data.tasks) {
        await tx.execute(`
          INSERT INTO tasks (id, title, description, list_id, list_name, assignee_id, branch_name, github_pr_number, github_pr_url, worker_completed, trello_url, updated_at)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `, [
          t.id, t.title, t.description || null, t.list_id, t.list_name, t.assignee_id || null,
          t.branch_name || null, t.github_pr_number || null, t.github_pr_url || null,
          t.worker_completed ? 1 : 0, t.trello_url || null, t.updated_at || null
        ]);
      }

      // Branches
      for (const b of data.branches) {
        await tx.execute(`
          INSERT INTO branches (branch_name, user_id, task_id, repo_name, created_at)
          VALUES (?, ?, ?, ?, ?)
        `, [b.branch_name, b.user_id, b.task_id || null, b.repo_name || "main-repository", b.created_at || null]);
      }

      // Messages
      for (const m of data.messages) {
        await tx.execute(`
          INSERT INTO messages (id, sender_id, sender_name, sender_avatar_url, text, channel, is_system, created_at)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?)
        `, [m.id, m.sender_id || null, m.sender_name, m.sender_avatar_url || null, m.text, m.channel || "#general", m.is_system ? 1 : 0, m.created_at]);
      }

      // Audit logs
      for (const a of data.auditLogs) {
        await tx.execute(`
          INSERT INTO audit_logs (id, user_id, user_role, action, resource, resource_id, ip, user_agent, status, details, created_at)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `, [a.id, a.user_id || null, a.user_role || null, a.action, a.resource || null, a.resource_id || null, a.ip || null, a.user_agent || null, a.status, a.details || null, a.created_at]);
      }
    });
  }

  public async switchEngineWithMigration(newProvider: DbEngineType, newInfo: DbConnectionInfo): Promise<{ success: boolean; message: string }> {
    try {
      console.log(`[DatabaseManager] Starting engine migration flow to ${newProvider.toUpperCase()}...`);

      // 1. Export backup data from current database
      const exportedData = await this.exportAllData();

      // 2. Target adapter connection & setup
      const targetAdapter = this.createAdapter(newProvider, newInfo);
      await targetAdapter.connect();

      // 3. Migration DDL on target adapter
      await MigrationEngine.runMigrations(targetAdapter);

      // 4. Import & Transform data into target adapter
      await this.importAllData(targetAdapter, exportedData);

      // 5. Verification
      const hc = await targetAdapter.healthCheck();
      if (!hc.connected) {
        await targetAdapter.disconnect();
        return { success: false, message: "No se pudo verificar la salud de la nueva base de datos." };
      }

      // 6. Switch Active Adapter
      if (this.activeAdapter) {
        await this.activeAdapter.disconnect();
      }
      this.activeAdapter = targetAdapter;
      this.currentConfig = { provider: newProvider, ...newInfo };

      console.log(`[DatabaseManager] Database engine successfully migrated to ${newProvider.toUpperCase()}`);
      return {
        success: true,
        message: `¡Migración completada con éxito! La aplicación ahora está utilizando ${newProvider.toUpperCase()} como Source of Truth.`
      };
    } catch (err: any) {
      console.error("[DatabaseManager] Error during database migration:", err);
      return {
        success: false,
        message: `Error durante el proceso de migración: ${err.message}`
      };
    }
  }

  public async getHealthStatus(): Promise<HealthCheckResult> {
    if (!this.activeAdapter) {
      await this.init().catch(() => {});
    }
    if (!this.activeAdapter || !this.activeAdapter.isConnected()) {
      return {
        connected: false,
        engine: "sqlite",
        version: "N/A",
        migrationStatus: "Offline",
        error: "Base de datos desconectada o en modo JSON local."
      };
    }
    return this.activeAdapter.healthCheck();
  }
}
