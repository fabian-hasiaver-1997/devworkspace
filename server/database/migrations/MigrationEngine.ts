import { DatabaseAdapter } from "../DatabaseAdapter";

export class MigrationEngine {
  public static async runMigrations(adapter: DatabaseAdapter): Promise<void> {
    const engine = adapter.getEngineType();
    console.log(`[MigrationEngine] Running dialect-agnostic migrations for engine: ${engine.toUpperCase()}...`);

    const autoIncType = (engine === "sqlite")
      ? "INTEGER PRIMARY KEY AUTOINCREMENT"
      : (engine === "postgres")
      ? "SERIAL PRIMARY KEY"
      : "INT AUTO_INCREMENT PRIMARY KEY";

    const boolType = (engine === "sqlite") ? "INTEGER DEFAULT 0" : (engine === "postgres") ? "BOOLEAN DEFAULT FALSE" : "TINYINT(1) DEFAULT 0";
    const boolTrue = (engine === "sqlite") ? "INTEGER DEFAULT 1" : (engine === "postgres") ? "BOOLEAN DEFAULT TRUE" : "TINYINT(1) DEFAULT 1";
    const textType = "TEXT";

    // 1. Create migrations_history table first
    if (engine === "sqlite") {
      await adapter.execute(`
        CREATE TABLE IF NOT EXISTS migrations_history (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          migration_name TEXT NOT NULL UNIQUE,
          executed_at TEXT NOT NULL
        );
      `);
    } else if (engine === "postgres") {
      await adapter.execute(`
        CREATE TABLE IF NOT EXISTS migrations_history (
          id SERIAL PRIMARY KEY,
          migration_name VARCHAR(255) NOT NULL UNIQUE,
          executed_at VARCHAR(100) NOT NULL
        );
      `);
    } else {
      await adapter.execute(`
        CREATE TABLE IF NOT EXISTS migrations_history (
          id INT AUTO_INCREMENT PRIMARY KEY,
          migration_name VARCHAR(255) NOT NULL UNIQUE,
          executed_at VARCHAR(100) NOT NULL
        );
      `);
    }

    // 2. Table: users
    await adapter.execute(`
      CREATE TABLE IF NOT EXISTS users (
        id VARCHAR(100) PRIMARY KEY,
        name VARCHAR(255) NOT NULL,
        email VARCHAR(255) NOT NULL UNIQUE,
        password_hash VARCHAR(255) NULL,
        role VARCHAR(50) DEFAULT 'developer',
        avatar_url VARCHAR(500) NULL,
        is_approved ${boolType},
        specialty VARCHAR(100) DEFAULT 'Fullstack',
        status VARCHAR(50) DEFAULT 'available',
        favorite_ide VARCHAR(50) DEFAULT 'vscode',
        created_at VARCHAR(100) NULL,
        updated_at VARCHAR(100) NULL
      );
    `);

    // 3. Table: integrations
    await adapter.execute(`
      CREATE TABLE IF NOT EXISTS integrations (
        id ${autoIncType},
        user_id VARCHAR(100) NOT NULL,
        platform VARCHAR(50) NOT NULL,
        username VARCHAR(255) NOT NULL,
        token_or_key ${textType} NULL,
        channel_or_meta VARCHAR(255) NULL,
        created_at VARCHAR(100) NULL
      );
    `);

    // 4. Table: tasks
    await adapter.execute(`
      CREATE TABLE IF NOT EXISTS tasks (
        id VARCHAR(100) PRIMARY KEY,
        title VARCHAR(500) NOT NULL,
        description ${textType} NULL,
        list_id VARCHAR(100) NOT NULL,
        list_name VARCHAR(100) NOT NULL,
        assignee_id VARCHAR(100) NULL,
        branch_name VARCHAR(255) NULL,
        github_pr_number INT NULL,
        github_pr_url VARCHAR(500) NULL,
        worker_completed ${boolType},
        trello_url VARCHAR(500) NULL,
        updated_at VARCHAR(100) NULL
      );
    `);

    // 5. Table: branches
    await adapter.execute(`
      CREATE TABLE IF NOT EXISTS branches (
        id ${autoIncType},
        branch_name VARCHAR(255) NOT NULL UNIQUE,
        user_id VARCHAR(100) NOT NULL,
        task_id VARCHAR(100) NULL,
        repo_name VARCHAR(255) NOT NULL,
        created_at VARCHAR(100) NULL
      );
    `);

    // 6. Table: app_config
    if (engine === "sqlite") {
      await adapter.execute(`
        CREATE TABLE IF NOT EXISTS app_config (
          id INTEGER PRIMARY KEY,
          github_token VARCHAR(500) NULL,
          github_owner VARCHAR(255) NULL,
          github_repo VARCHAR(255) NULL,
          git_provider VARCHAR(50) DEFAULT 'github',
          gitlab_token VARCHAR(500) NULL,
          gitlab_owner VARCHAR(255) NULL,
          gitlab_repo VARCHAR(255) NULL,
          trello_key VARCHAR(255) NULL,
          trello_token VARCHAR(500) NULL,
          trello_board_id VARCHAR(100) NULL,
          trello_to_do_list_id VARCHAR(100) NULL,
          trello_in_progress_list_id VARCHAR(100) NULL,
          trello_done_list_id VARCHAR(100) NULL,
          leader_password VARCHAR(255) NULL,
          leader_name VARCHAR(255) NULL,
          leader_github_username VARCHAR(255) NULL,
          leader_avatar_url VARCHAR(500) NULL,
          leader_email VARCHAR(255) NULL,
          password_last_changed VARCHAR(100) NULL,
          leader_slack_username VARCHAR(255) NULL,
          db_provider VARCHAR(50) DEFAULT 'json',
          db_host VARCHAR(255) NULL,
          db_port VARCHAR(50) NULL,
          db_user VARCHAR(255) NULL,
          db_password VARCHAR(255) NULL,
          db_name VARCHAR(255) NULL,
          smtp_password VARCHAR(255) NULL,
          updated_at VARCHAR(100) NULL
        );
      `);
    } else if (engine === "postgres") {
      await adapter.execute(`
        CREATE TABLE IF NOT EXISTS app_config (
          id INT PRIMARY KEY,
          github_token VARCHAR(500) NULL,
          github_owner VARCHAR(255) NULL,
          github_repo VARCHAR(255) NULL,
          git_provider VARCHAR(50) DEFAULT 'github',
          gitlab_token VARCHAR(500) NULL,
          gitlab_owner VARCHAR(255) NULL,
          gitlab_repo VARCHAR(255) NULL,
          trello_key VARCHAR(255) NULL,
          trello_token VARCHAR(500) NULL,
          trello_board_id VARCHAR(100) NULL,
          trello_to_do_list_id VARCHAR(100) NULL,
          trello_in_progress_list_id VARCHAR(100) NULL,
          trello_done_list_id VARCHAR(100) NULL,
          leader_password VARCHAR(255) NULL,
          leader_name VARCHAR(255) NULL,
          leader_github_username VARCHAR(255) NULL,
          leader_avatar_url VARCHAR(500) NULL,
          leader_email VARCHAR(255) NULL,
          password_last_changed VARCHAR(100) NULL,
          leader_slack_username VARCHAR(255) NULL,
          db_provider VARCHAR(50) DEFAULT 'json',
          db_host VARCHAR(255) NULL,
          db_port VARCHAR(50) NULL,
          db_user VARCHAR(255) NULL,
          db_password VARCHAR(255) NULL,
          db_name VARCHAR(255) NULL,
          smtp_password VARCHAR(255) NULL,
          updated_at VARCHAR(100) NULL
        );
      `);
    } else {
      await adapter.execute(`
        CREATE TABLE IF NOT EXISTS app_config (
          id INT PRIMARY KEY,
          github_token VARCHAR(500) NULL,
          github_owner VARCHAR(255) NULL,
          github_repo VARCHAR(255) NULL,
          git_provider VARCHAR(50) DEFAULT 'github',
          gitlab_token VARCHAR(500) NULL,
          gitlab_owner VARCHAR(255) NULL,
          gitlab_repo VARCHAR(255) NULL,
          trello_key VARCHAR(255) NULL,
          trello_token VARCHAR(500) NULL,
          trello_board_id VARCHAR(100) NULL,
          trello_to_do_list_id VARCHAR(100) NULL,
          trello_in_progress_list_id VARCHAR(100) NULL,
          trello_done_list_id VARCHAR(100) NULL,
          leader_password VARCHAR(255) NULL,
          leader_name VARCHAR(255) NULL,
          leader_github_username VARCHAR(255) NULL,
          leader_avatar_url VARCHAR(500) NULL,
          leader_email VARCHAR(255) NULL,
          password_last_changed VARCHAR(100) NULL,
          leader_slack_username VARCHAR(255) NULL,
          db_provider VARCHAR(50) DEFAULT 'json',
          db_host VARCHAR(255) NULL,
          db_port VARCHAR(50) NULL,
          db_user VARCHAR(255) NULL,
          db_password VARCHAR(255) NULL,
          db_name VARCHAR(255) NULL,
          smtp_password VARCHAR(255) NULL,
          updated_at VARCHAR(100) NULL
        );
      `);
    }

    // 7. Table: messages
    await adapter.execute(`
      CREATE TABLE IF NOT EXISTS messages (
        id VARCHAR(100) PRIMARY KEY,
        sender_id VARCHAR(100) NULL,
        sender_name VARCHAR(255) NOT NULL,
        sender_avatar_url VARCHAR(500) NULL,
        text ${textType} NOT NULL,
        channel VARCHAR(100) DEFAULT '#general',
        is_system ${boolType},
        created_at VARCHAR(100) NOT NULL
      );
    `);

    // 8. Table: audit_logs
    await adapter.execute(`
      CREATE TABLE IF NOT EXISTS audit_logs (
        id VARCHAR(100) PRIMARY KEY,
        user_id VARCHAR(100) NULL,
        user_role VARCHAR(50) NULL,
        action VARCHAR(100) NOT NULL,
        resource VARCHAR(255) NULL,
        resource_id VARCHAR(100) NULL,
        ip VARCHAR(100) NULL,
        user_agent VARCHAR(255) NULL,
        status VARCHAR(50) NOT NULL,
        details ${textType} NULL,
        created_at VARCHAR(100) NOT NULL
      );
    `);

    // Record migration in history
    try {
      await adapter.execute(
        `INSERT INTO migrations_history (migration_name, executed_at) VALUES (?, ?)`,
        [`v1.0_initial_schema_${engine}`, new Date().toISOString()]
      );
    } catch (e) {
      // Ignored if duplicate
    }

    console.log(`[MigrationEngine] All tables successfully created/verified for ${engine.toUpperCase()}`);
  }
}
