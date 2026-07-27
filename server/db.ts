import mysql from "mysql2/promise";
import dotenv from "dotenv";
import net from "net";
import fs from "fs";
import path from "path";
import { ServerState, AppConfig, WorkerProfile, Task, BranchLog, ChatMessage } from "../src/types";
import { config as appConfig } from "./config";

dotenv.config();

let pool: mysql.Pool | null = null;
let isConnected = false;

export async function testDbConnection(config: Partial<AppConfig>): Promise<{ success: boolean; message: string }> {
  const provider = config.dbProvider || "mysql";

  if (provider === "sqlite" || provider === "json") {
    return {
      success: true,
      message: `¡Modo de almacenamiento local (${provider.toUpperCase()}) activo! No requiere de servidores externos.`
    };
  }

  const hostCandidates = Array.from(new Set([
    config.dbHost,
    appConfig.db.host,
    "localhost",
    "127.0.0.1"
  ].filter(Boolean))) as string[];

  const user = config.dbUser || appConfig.db.user || "root";
  const password = config.dbPassword ?? appConfig.db.password ?? "";
  const database = config.dbName || appConfig.db.name || "devworkspace";
  const port = parseInt(config.dbPort || appConfig.db.port.toString() || "3306", 10);

  if (provider === "mysql") {
    let lastErrMsg = "";
    for (const host of hostCandidates) {
      try {
        const conn = await mysql.createConnection({
          host,
          user,
          password,
          port,
          connectTimeout: 2000,
        });
        await conn.end();
        return {
          success: true,
          message: `¡Conexión exitosa! El servidor MySQL respondió correctamente en ${host}:${port}.`
        };
      } catch (err: any) {
        lastErrMsg = err.message;
      }
    }
    return {
      success: false,
      message: `Error de conexión MySQL: ${lastErrMsg || "No se pudo conectar"}`
    };
  }

  if (provider === "postgres") {
    return new Promise((resolve) => {
      const socket = new net.Socket();
      socket.setTimeout(2000);

      socket.on("connect", () => {
        socket.destroy();
        resolve({
          success: true,
          message: `¡Conexión de socket exitosa! El servidor PostgreSQL está escuchando en ${hostCandidates[0]}:${port}. Listo para aprovisionamiento.`
        });
      });

      socket.on("error", (err: any) => {
        socket.destroy();
        resolve({
          success: false,
          message: `No se pudo conectar a PostgreSQL en ${hostCandidates[0]}:${port}. Detalle: ${err.message}`
        });
      });

      socket.on("timeout", () => {
        socket.destroy();
        resolve({
          success: false,
          message: `La conexión a PostgreSQL en ${hostCandidates[0]}:${port} excedió el tiempo de respuesta.`
        });
      });

      socket.connect(port, hostCandidates[0] || "localhost");
    });
  }

  return { success: false, message: "Proveedor de base de datos no soportado." };
}

async function migrateJsonUsersToMysql(connection: mysql.PoolConnection) {
  const USERS_FILE = path.join(process.cwd(), "users-db.json");
  if (!fs.existsSync(USERS_FILE)) return;

  try {
    const data = fs.readFileSync(USERS_FILE, "utf-8");
    const users = JSON.parse(data);
    if (Array.isArray(users)) {
      for (const u of users) {
        if (!u.email) continue;
        const cleanEmail = u.email.toLowerCase().trim();
        const role = u.role || "developer";
        const isApproved = u.isApproved ? 1 : 0;
        await connection.query(`
          INSERT INTO users (id, name, email, password_hash, role, is_approved)
          VALUES (?, ?, ?, ?, ?, ?)
          ON DUPLICATE KEY UPDATE
            name = VALUES(name),
            password_hash = COALESCE(users.password_hash, VALUES(password_hash)),
            role = VALUES(role),
            is_approved = VALUES(is_approved)
        `, [
          u.id || Math.random().toString(36).substring(2, 11),
          u.fullName || u.name || cleanEmail.split("@")[0],
          cleanEmail,
          u.passwordHash || null,
          role,
          isApproved
        ]);
      }
      console.log(`[DB] Migrated/Synchronized ${users.length} user(s) from users-db.json into MySQL users table.`);
    }
  } catch (err) {
    console.error("[DB] Error migrating users-db.json to MySQL:", err);
  }
}

export async function initDb(config?: AppConfig) {
  const provider = config?.dbProvider || appConfig.db.provider;

  if (provider === "sqlite" || provider === "json") {
    console.log(`[DB] Using portable local storage (${provider.toUpperCase()}). External DB connection skipped.`);
    pool = null;
    isConnected = false;
    return;
  }

  const hostCandidates = Array.from(new Set([
    config?.dbHost,
    appConfig.db.host,
    "localhost",
    "127.0.0.1"
  ].filter(Boolean))) as string[];

  const user = config?.dbUser || appConfig.db.user || "root";
  const password = config?.dbPassword ?? appConfig.db.password ?? "";
  const database = config?.dbName || appConfig.db.name || "devworkspace";
  const port = parseInt(config?.dbPort || appConfig.db.port.toString() || "3306", 10);

  let connectedHost: string | null = null;
  let lastError: any = null;

  for (const host of hostCandidates) {
    try {
      console.log(`[DB] Attempting MySQL connection to '${database}' on ${host}:${port} as '${user}'...`);
      const tempConnection = await mysql.createConnection({
        host,
        user,
        password,
        port,
        connectTimeout: 2000,
      });

      console.log(`[DB] Successfully connected to MySQL server on ${host}:${port}. Checking/creating database '${database}'...`);
      await tempConnection.query(`CREATE DATABASE IF NOT EXISTS \`${database}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;`);
      await tempConnection.end();

      connectedHost = host;
      break;
    } catch (err: any) {
      lastError = err;
    }
  }

  if (!connectedHost) {
    console.warn(`\n⚠️  [DB] Relational MySQL database connection failed: ${lastError?.message || "Could not connect"}`);
    console.warn("⚠️  [DB] Falling back to local file 'server-db.json' for storage.\n");
    pool = null;
    isConnected = false;
    return;
  }

  try {
    pool = mysql.createPool({
      host: connectedHost,
      user,
      password,
      database,
      port,
      waitForConnections: true,
      connectionLimit: 10,
      queueLimit: 0,
      enableKeepAlive: true,
      keepAliveInitialDelay: 10000,
    });

    const connection = await pool.getConnection();
    console.log(`[DB] MySQL connection pool verified successfully on ${connectedHost}:${port}.`);
    isConnected = true;

    await createTables(connection);
    await migrateJsonUsersToMysql(connection);
    connection.release();
    console.log("[DB] All required MySQL tables verified and synchronized.");
  } catch (err: any) {
    console.warn(`\n⚠️  [DB] Error setting up MySQL pool/tables: ${err.message}`);
    pool = null;
    isConnected = false;
  }
}

export function isDbConnected(): boolean {
  return isConnected;
}

export function getPool(): mysql.Pool {
  if (!pool) {
    throw new Error("MySQL Database pool is not initialized or disconnected.");
  }
  return pool;
}

async function createTables(connection: mysql.PoolConnection) {
  // Create tables using connection query, matches the database.sql schema
  
  // 1. Users
  await connection.query(`
    CREATE TABLE IF NOT EXISTS users (
      id VARCHAR(100) PRIMARY KEY,
      name VARCHAR(255) NOT NULL,
      email VARCHAR(255) NOT NULL UNIQUE,
      password_hash VARCHAR(255) NULL,
      role ENUM('developer', 'project_leader') DEFAULT 'developer',
      avatar_url VARCHAR(500) NULL,
      is_approved BOOLEAN DEFAULT FALSE,
      specialty VARCHAR(100) DEFAULT 'Fullstack',
      status VARCHAR(50) DEFAULT 'available',
      favorite_ide VARCHAR(50) DEFAULT 'vscode',
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
    );
  `);

  try {
    await connection.query("ALTER TABLE users ADD COLUMN is_approved BOOLEAN DEFAULT FALSE;");
  } catch (e) {}
  try {
    await connection.query("ALTER TABLE users ADD COLUMN specialty VARCHAR(100) DEFAULT 'Fullstack';");
  } catch (e) {}
  try {
    await connection.query("ALTER TABLE users ADD COLUMN status VARCHAR(50) DEFAULT 'available';");
  } catch (e) {}
  try {
    await connection.query("ALTER TABLE users ADD COLUMN favorite_ide VARCHAR(50) DEFAULT 'vscode';");
  } catch (e) {}

  // 2. Integrations
  await connection.query(`
    CREATE TABLE IF NOT EXISTS integrations (
      id INT AUTO_INCREMENT PRIMARY KEY,
      user_id VARCHAR(100) NOT NULL,
      platform ENUM('trello', 'slack', 'github', 'gitlab') NOT NULL,
      username VARCHAR(255) NOT NULL,
      token_or_key TEXT NULL,
      channel_or_meta VARCHAR(255) NULL,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      UNIQUE KEY uq_user_platform (user_id, platform),
      CONSTRAINT fk_integrations_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );
  `);

  // 3. Tasks
  await connection.query(`
    CREATE TABLE IF NOT EXISTS tasks (
      id VARCHAR(100) PRIMARY KEY,
      title VARCHAR(500) NOT NULL,
      description TEXT NULL,
      list_id VARCHAR(100) NOT NULL,
      list_name VARCHAR(100) NOT NULL,
      assignee_id VARCHAR(100) NULL,
      branch_name VARCHAR(255) NULL,
      github_pr_number INT NULL,
      github_pr_url VARCHAR(500) NULL,
      worker_completed BOOLEAN DEFAULT FALSE,
      trello_url VARCHAR(500) NULL,
      updated_at VARCHAR(100) NULL,
      CONSTRAINT fk_tasks_assignee FOREIGN KEY (assignee_id) REFERENCES users(id) ON DELETE SET NULL
    );
  `);

  // 4. Branches
  await connection.query(`
    CREATE TABLE IF NOT EXISTS branches (
      id INT AUTO_INCREMENT PRIMARY KEY,
      branch_name VARCHAR(255) NOT NULL UNIQUE,
      user_id VARCHAR(100) NOT NULL,
      task_id VARCHAR(100) NULL,
      repo_name VARCHAR(255) NOT NULL,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      CONSTRAINT fk_branches_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
      CONSTRAINT fk_branches_task FOREIGN KEY (task_id) REFERENCES tasks(id) ON DELETE SET NULL
    );
  `);

  // 5. Global Config
  await connection.query(`
    CREATE TABLE IF NOT EXISTS app_config (
      id INT AUTO_INCREMENT PRIMARY KEY,
      github_token VARCHAR(500) NULL,
      github_owner VARCHAR(255) NULL,
      github_repo VARCHAR(255) NULL,
      git_provider ENUM('github', 'gitlab') DEFAULT 'github',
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
      updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
    );
  `);

  try {
    await connection.query("ALTER TABLE app_config DROP COLUMN sandbox_mode;");
  } catch (e) {}

  try {
    await connection.query("ALTER TABLE app_config ADD COLUMN IF NOT EXISTS leader_slack_username VARCHAR(255) NULL;");
  } catch (err) {
    try {
      await connection.query("ALTER TABLE app_config ADD COLUMN leader_slack_username VARCHAR(255) NULL;");
    } catch (e) {}
  }

  // Database setup modular fields alter
  try {
    await connection.query("ALTER TABLE app_config ADD COLUMN db_provider VARCHAR(50) DEFAULT 'json';");
  } catch (e) {}
  try {
    await connection.query("ALTER TABLE app_config ADD COLUMN db_host VARCHAR(255) NULL;");
  } catch (e) {}
  try {
    await connection.query("ALTER TABLE app_config ADD COLUMN db_port VARCHAR(50) NULL;");
  } catch (e) {}
  try {
    await connection.query("ALTER TABLE app_config ADD COLUMN db_user VARCHAR(255) NULL;");
  } catch (e) {}
  try {
    await connection.query("ALTER TABLE app_config ADD COLUMN db_password VARCHAR(255) NULL;");
  } catch (e) {}
  try {
    await connection.query("ALTER TABLE app_config ADD COLUMN db_name VARCHAR(255) NULL;");
  } catch (e) {}

  // 6. Chat Messages
  await connection.query(`
    CREATE TABLE IF NOT EXISTS messages (
      id VARCHAR(100) PRIMARY KEY,
      sender_id VARCHAR(100) NULL,
      sender_name VARCHAR(255) NOT NULL,
      sender_avatar_url VARCHAR(500) NULL,
      text TEXT NOT NULL,
      channel VARCHAR(100) DEFAULT '#general',
      is_system BOOLEAN DEFAULT FALSE,
      created_at VARCHAR(100) NOT NULL
    );
  `);
}

export async function syncStateToMysql(state: any) {
  if (!isConnected || !pool) return;

  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();

    // 1. Sync Config
    if (state.config) {
      const config = state.config;
      await connection.query(`
        INSERT INTO app_config (
          id, github_token, github_owner, github_repo, git_provider,
          gitlab_token, gitlab_owner, gitlab_repo, trello_key, trello_token,
          trello_board_id, trello_to_do_list_id, trello_in_progress_list_id, trello_done_list_id,
          leader_password, leader_name, leader_github_username, leader_avatar_url, leader_email, password_last_changed, leader_slack_username,
          db_provider, db_host, db_port, db_user, db_password, db_name
        ) VALUES (1, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ON DUPLICATE KEY UPDATE
          github_token = VALUES(github_token),
          github_owner = VALUES(github_owner),
          github_repo = VALUES(github_repo),
          git_provider = VALUES(git_provider),
          gitlab_token = VALUES(gitlab_token),
          gitlab_owner = VALUES(gitlab_owner),
          gitlab_repo = VALUES(gitlab_repo),
          trello_key = VALUES(trello_key),
          trello_token = VALUES(trello_token),
          trello_board_id = VALUES(trello_board_id),
          trello_to_do_list_id = VALUES(trello_to_do_list_id),
          trello_in_progress_list_id = VALUES(trello_in_progress_list_id),
          trello_done_list_id = VALUES(trello_done_list_id),
          leader_password = VALUES(leader_password),
          leader_name = VALUES(leader_name),
          leader_github_username = VALUES(leader_github_username),
          leader_avatar_url = VALUES(leader_avatar_url),
          leader_email = VALUES(leader_email),
          password_last_changed = VALUES(password_last_changed),
          leader_slack_username = VALUES(leader_slack_username),
          db_provider = VALUES(db_provider),
          db_host = VALUES(db_host),
          db_port = VALUES(db_port),
          db_user = VALUES(db_user),
          db_password = VALUES(db_password),
          db_name = VALUES(db_name)
      `, [
        config.githubToken ?? null,
        config.githubOwner ?? null,
        config.githubRepo ?? null,
        config.gitProvider ?? "github",
        config.gitlabToken ?? null,
        config.gitlabOwner ?? null,
        config.gitlabRepo ?? null,
        config.trelloKey ?? null,
        config.trelloToken ?? null,
        config.trelloBoardId ?? null,
        config.trelloToDoListId ?? null,
        config.trelloInProgressListId ?? null,
        config.trelloDoneListId ?? null,
        config.leaderPassword ?? null,
        config.leaderName ?? null,
        config.leaderGithubUsername ?? null,
        config.leaderAvatarUrl ?? null,
        config.leaderEmail ?? null,
        config.passwordLastChanged ?? null,
        config.leaderSlackUsername ?? null,
        config.dbProvider ?? "json",
        config.dbHost ?? null,
        config.dbPort ?? null,
        config.dbUser ?? null,
        config.dbPassword ?? null,
        config.dbName ?? null
      ]);
    }

    // 2. Sync Workers
    if (state.workers && Array.isArray(state.workers)) {
      for (const w of state.workers) {
        await connection.query(`
          INSERT INTO users (id, name, email, password_hash, role, avatar_url, is_approved, specialty, status, favorite_ide)
          VALUES (?, ?, ?, NULL, 'developer', ?, ?, ?, ?, ?)
          ON DUPLICATE KEY UPDATE
            name = VALUES(name),
            email = VALUES(email),
            avatar_url = VALUES(avatar_url),
            is_approved = VALUES(is_approved),
            specialty = VALUES(specialty),
            status = VALUES(status),
            favorite_ide = VALUES(favorite_ide)
        `, [
          w.id,
          w.name,
          w.email || `${w.id}@devworkspace.local`,
          w.avatarUrl || null,
          w.isApproved ?? false,
          w.specialty || "Fullstack",
          w.status || "available",
          w.favoriteIde || "vscode"
        ]);

        await connection.query("DELETE FROM integrations WHERE user_id = ?", [w.id]);

        if (w.trelloUsername || w.name) {
          await connection.query(`
            INSERT INTO integrations (user_id, platform, username)
            VALUES (?, 'trello', ?)
          `, [w.id, w.trelloUsername || w.name]);
        }

        if (w.slackUsername) {
          await connection.query(`
            INSERT INTO integrations (user_id, platform, username)
            VALUES (?, 'slack', ?)
          `, [w.id, w.slackUsername]);
        }

        if (w.githubUsername) {
          await connection.query(`
            INSERT INTO integrations (user_id, platform, username)
            VALUES (?, 'github', ?)
          `, [w.id, w.githubUsername]);
        }

        if (w.gitlabUsername) {
          await connection.query(`
            INSERT INTO integrations (user_id, platform, username)
            VALUES (?, 'gitlab', ?)
          `, [w.id, w.gitlabUsername]);
        }
      }
    }

    // Leader Sync
    let resolvedLeaderId = "leader";
    if (state.config && (state.config.leaderEmail || state.config.leaderName)) {
      const config = state.config;
      const emailToLookUp = config.leaderEmail || "leader@devworkspace.local";

      // Look up existing user by ID 'leader' or by the configured leader email
      const [existingLeaderRows]: any = await connection.query(
        "SELECT id, email FROM users WHERE id = 'leader' OR email = ?",
        [emailToLookUp]
      );

      if (existingLeaderRows.length > 0) {
        // Prefer matching by email if possible, else match by ID 'leader'
        const matchByEmail = existingLeaderRows.find((r: any) => r.email === emailToLookUp);
        resolvedLeaderId = matchByEmail ? matchByEmail.id : existingLeaderRows[0].id;

        // Update details of the existing user row
        await connection.query(`
          UPDATE users SET
            name = ?,
            email = ?,
            role = 'project_leader',
            avatar_url = ?
          WHERE id = ?
        `, [
          config.leaderName || "Project Leader",
          emailToLookUp,
          config.leaderAvatarUrl || null,
          resolvedLeaderId
        ]);
      } else {
        // No such user exists; create a new user record with ID 'leader'
        resolvedLeaderId = "leader";
        await connection.query(`
          INSERT INTO users (id, name, email, password_hash, role, avatar_url)
          VALUES (?, ?, ?, NULL, 'project_leader', ?)
        `, [
          resolvedLeaderId,
          config.leaderName || "Project Leader",
          emailToLookUp,
          config.leaderAvatarUrl || null
        ]);
      }

      // Sync leader integrations safely
      await connection.query("DELETE FROM integrations WHERE user_id = ?", [resolvedLeaderId]);

      if (config.leaderGithubUsername) {
        await connection.query(`
          INSERT INTO integrations (user_id, platform, username)
          VALUES (?, 'github', ?)
        `, [resolvedLeaderId, config.leaderGithubUsername]);
      }

      if (config.leaderSlackUsername) {
        await connection.query(`
          INSERT INTO integrations (user_id, platform, username)
          VALUES (?, 'slack', ?)
        `, [resolvedLeaderId, config.leaderSlackUsername]);
      }
    }

    // 3. Sync Tasks
    if (state.tasks && Array.isArray(state.tasks)) {
      for (const t of state.tasks) {
        if (t.assigneeId) {
          const [userRows]: any = await connection.query("SELECT id FROM users WHERE id = ?", [t.assigneeId]);
          if (userRows.length === 0) {
            await connection.query(`
              INSERT INTO users (id, name, email, role)
              VALUES (?, 'Asignado Desconocido', ?, 'developer')
            `, [t.assigneeId, `${t.assigneeId}@devworkspace.local`]);
          }
        }

        await connection.query(`
          INSERT INTO tasks (id, title, description, list_id, list_name, assignee_id, branch_name, github_pr_number, github_pr_url, worker_completed, trello_url, updated_at)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
          ON DUPLICATE KEY UPDATE
            title = VALUES(title),
            description = VALUES(description),
            list_id = VALUES(list_id),
            list_name = VALUES(list_name),
            assignee_id = VALUES(assignee_id),
            branch_name = VALUES(branch_name),
            github_pr_number = VALUES(github_pr_number),
            github_pr_url = VALUES(github_pr_url),
            worker_completed = VALUES(worker_completed),
            trello_url = VALUES(trello_url),
            updated_at = VALUES(updated_at)
        `, [
          t.id,
          t.title,
          t.description || null,
          t.listId,
          t.listName,
          t.assigneeId || null,
          t.branchName || null,
          t.githubPrNumber || null,
          t.githubPrUrl || null,
          t.workerCompleted ?? false,
          t.trelloUrl || null,
          t.updatedAt || null
        ]);
      }
    }

    // 4. Sync Automatically Created Branches
    if (state.logs && Array.isArray(state.logs)) {
      for (const log of state.logs) {
        let assignedUserId = resolvedLeaderId;
        if (log.taskId) {
          const task = state.tasks?.find((t: any) => t.id === log.taskId);
          if (task && task.assigneeId) {
            assignedUserId = task.assigneeId;
          }
        }

        const [userCheck]: any = await connection.query("SELECT id FROM users WHERE id = ?", [assignedUserId]);
        if (userCheck.length === 0) {
          assignedUserId = resolvedLeaderId;
        }

        if (log.taskId) {
          const [taskCheck]: any = await connection.query("SELECT id FROM tasks WHERE id = ?", [log.taskId]);
          if (taskCheck.length === 0) {
            log.taskId = null;
          }
        }

        await connection.query(`
          INSERT INTO branches (branch_name, user_id, task_id, repo_name, created_at)
          VALUES (?, ?, ?, ?, ?)
          ON DUPLICATE KEY UPDATE
            user_id = VALUES(user_id),
            task_id = VALUES(task_id),
            repo_name = VALUES(repo_name),
            created_at = VALUES(created_at)
        `, [
          log.branchName,
          assignedUserId,
          log.taskId || null,
          state.config?.githubRepo || "main-repository",
          log.createdAt ? new Date(log.createdAt) : new Date()
        ]);
      }
    }

    // 5. Sync Chat Messages
    if (state.messages && Array.isArray(state.messages)) {
      for (const msg of state.messages) {
        await connection.query(`
          INSERT INTO messages (id, sender_id, sender_name, sender_avatar_url, text, channel, is_system, created_at)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?)
          ON DUPLICATE KEY UPDATE
            sender_id = VALUES(sender_id),
            sender_name = VALUES(sender_name),
            sender_avatar_url = VALUES(sender_avatar_url),
            text = VALUES(text),
            channel = VALUES(channel),
            is_system = VALUES(is_system),
            created_at = VALUES(created_at)
        `, [
          msg.id,
          msg.senderId || null,
          msg.senderName,
          msg.senderAvatarUrl || null,
          msg.text,
          msg.channel || "#general",
          msg.isSystem ?? false,
          msg.createdAt
        ]);
      }
    }

    await connection.commit();
    console.log("[DB] MySQL database tables synchronized with in-memory state successfully.");
  } catch (err: any) {
    await connection.rollback();
    console.error("[DB] Error synchronizing state to MySQL database:", err);
  } finally {
    connection.release();
  }
}

export async function loadStateFromMysql(): Promise<ServerState | null> {
  if (!isConnected || !pool) return null;

  const connection = await pool.getConnection();
  try {
    // 1. Fetch Global App Config
    const [configRows]: any = await connection.query("SELECT * FROM app_config WHERE id = 1");
    if (configRows.length === 0) {
      return null; // Empty config means DB hasn't been seeded yet
    }
    const c = configRows[0];
    const config: AppConfig = {
      githubToken: c.github_token || "",
      githubOwner: c.github_owner || "",
      githubRepo: c.github_repo || "",
      gitProvider: c.git_provider || "github",
      gitlabToken: c.gitlab_token || "",
      gitlabOwner: c.gitlab_owner || "",
      gitlabRepo: c.gitlab_repo || "",
      trelloKey: c.trello_key || "",
      trelloToken: c.trello_token || "",
      trelloBoardId: c.trello_board_id || "",
      trelloToDoListId: c.trello_to_do_list_id || "list-todo",
      trelloInProgressListId: c.trello_in_progress_list_id || "list-inprogress",
      trelloDoneListId: c.trello_done_list_id || "list-done",
      leaderPassword: c.leader_password || "admin",
      leaderName: c.leader_name || "Líder de Proyecto",
      leaderGithubUsername: c.leader_github_username || "",
      leaderAvatarUrl: c.leader_avatar_url || "",
      leaderEmail: c.leader_email || "",
      passwordLastChanged: c.password_last_changed || "",
      leaderSlackUsername: c.leader_slack_username || "",
      dbProvider: c.db_provider || "json",
      dbHost: c.db_host || "localhost",
      dbPort: c.db_port || "3306",
      dbUser: c.db_user || "root",
      dbPassword: c.db_password || "",
      dbName: c.db_name || "devworkspace"
    };

    // 2. Fetch Developer Workers
    const [userRows]: any = await connection.query("SELECT * FROM users WHERE role = 'developer'");
    const workers: WorkerProfile[] = [];
    for (const u of userRows) {
      const [intRows]: any = await connection.query("SELECT platform, username FROM integrations WHERE user_id = ?", [u.id]);
      const worker: WorkerProfile & { trelloUsername?: string } = {
        id: u.id,
        name: u.name,
        avatarUrl: u.avatar_url || "",
        email: u.email || "",
        isApproved: u.is_approved === 1 || u.is_approved === true,
        specialty: u.specialty || "Fullstack",
        status: u.status || "available",
        favoriteIde: u.favorite_ide || "vscode"
      };
      for (const int of intRows) {
        if (int.platform === "github") {
          worker.githubUsername = int.username;
        } else if (int.platform === "gitlab") {
          worker.gitlabUsername = int.username;
        } else if (int.platform === "slack") {
          worker.slackUsername = int.username;
        } else if (int.platform === "trello") {
          worker.trelloUsername = int.username;
        }
      }
      workers.push(worker);
    }

    // 3. Fetch Tasks
    const [taskRows]: any = await connection.query("SELECT * FROM tasks");
    const tasks: Task[] = taskRows.map((t: any) => ({
      id: t.id,
      title: t.title,
      description: t.description || "",
      listId: t.list_id,
      listName: t.list_name,
      assigneeId: t.assignee_id || null,
      branchName: t.branch_name || null,
      githubPrNumber: t.github_pr_number || null,
      githubPrUrl: t.github_pr_url || null,
      trelloUrl: t.trello_url || undefined,
      updatedAt: t.updated_at || new Date().toISOString(),
      workerCompleted: t.worker_completed === 1 || t.worker_completed === true
    }));

    // 4. Fetch Branch / Activity Logs
    const [branchRows]: any = await connection.query(`
      SELECT b.id, b.branch_name, b.task_id, b.created_at, t.title AS task_title, t.github_pr_number, u.name AS user_name
      FROM branches b
      LEFT JOIN tasks t ON b.task_id = t.id
      LEFT JOIN users u ON b.user_id = u.id
      ORDER BY b.created_at DESC
    `);
    const logs: BranchLog[] = branchRows.map((b: any) => ({
      id: `log-${b.id}`,
      taskId: b.task_id || "",
      taskTitle: b.task_title || "Acción del Sistema",
      branchName: b.branch_name,
      createdByName: b.user_name || "Sistema",
      createdAt: b.created_at ? new Date(b.created_at).toISOString() : new Date().toISOString(),
      status: b.github_pr_number ? "pr_created" : "created"
    }));

    // 5. Fetch Chat Messages
    const [msgRows]: any = await connection.query("SELECT * FROM messages ORDER BY created_at ASC");
    const messages: ChatMessage[] = msgRows.map((m: any) => ({
      id: m.id,
      senderId: m.sender_id || undefined,
      senderName: m.sender_name,
      senderAvatarUrl: m.sender_avatar_url || undefined,
      text: m.text,
      channel: m.channel || "#general",
      isSystem: m.is_system === 1 || m.is_system === true,
      createdAt: m.created_at
    }));

    return {
      config,
      workers,
      tasks,
      logs,
      messages
    };
  } catch (err) {
    console.error("[DB] Error loading state from MySQL database:", err);
    return null;
  } finally {
    connection.release();
  }
}
