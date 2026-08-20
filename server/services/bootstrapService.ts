import fs from "fs";
import path from "path";
import { userRepository, configRepository } from "../database/repositories";
import { hashPassword, generateToken } from "./authService";
import { recordAuditLog } from "./securityService";
import { DatabaseManager } from "../database/DatabaseManager";
import { DbEngineType, DbConnectionInfo } from "../database/DatabaseAdapter";

export type BootstrapState = 
  | "UNINITIALIZED"
  | "BOOTSTRAPPING"
  | "LEADER_CREATED"
  | "STORAGE_CONFIGURING"
  | "STORAGE_READY"
  | "READY";

export interface BootstrapData {
  state: BootstrapState;
  leaderCreated: boolean;
  bootstrapCompleted: boolean;
  leader?: {
    id: string;
    fullName: string;
    email: string;
    passwordHash: string;
    createdAt: string;
  };
  storageConfig?: {
    provider: string;
    host?: string;
    port?: string;
    user?: string;
    password?: string;
    database?: string;
    filePath?: string;
  };
  updatedAt: string;
}

const BOOTSTRAP_FILE = path.join(process.cwd(), "server-bootstrap.json");

function loadBootstrapFile(): BootstrapData {
  if (fs.existsSync(BOOTSTRAP_FILE)) {
    try {
      const content = fs.readFileSync(BOOTSTRAP_FILE, "utf-8");
      return JSON.parse(content);
    } catch (e) {
      console.error("[BootstrapService] Error reading bootstrap file:", e);
    }
  }
  return {
    state: "UNINITIALIZED",
    leaderCreated: false,
    bootstrapCompleted: false,
    updatedAt: new Date().toISOString()
  };
}

function saveBootstrapFile(data: BootstrapData): void {
  try {
    data.updatedAt = new Date().toISOString();
    fs.writeFileSync(BOOTSTRAP_FILE, JSON.stringify(data, null, 2), "utf-8");
  } catch (e) {
    console.error("[BootstrapService] Error writing bootstrap file:", e);
  }
}

export class BootstrapService {
  private static instance: BootstrapService | null = null;

  public static getInstance(): BootstrapService {
    if (!BootstrapService.instance) {
      BootstrapService.instance = new BootstrapService();
    }
    return BootstrapService.instance;
  }

  public async getStatus(): Promise<{
    state: BootstrapState;
    hasLeader: boolean;
    bootstrapCompleted: boolean;
    leaderEmail?: string;
    activeStorage: string;
  }> {
    const fileData = loadBootstrapFile();
    
    // Check if leader exists in active database
    let hasLeaderInDb = false;
    let leaderEmail = fileData.leader?.email;

    try {
      const leaders = await userRepository.findLeaders();
      if (leaders && leaders.length > 0) {
        hasLeaderInDb = true;
        leaderEmail = leaders[0].email;
      }
    } catch (e) {
      // Database might not be initialized yet
    }

    const hasLeader = fileData.leaderCreated || hasLeaderInDb;
    let state: BootstrapState = fileData.state;

    if (hasLeader && fileData.bootstrapCompleted) {
      state = "READY";
    } else if (hasLeader && !fileData.bootstrapCompleted) {
      if (state === "UNINITIALIZED") state = "LEADER_CREATED";
    } else if (!hasLeader) {
      state = "UNINITIALIZED";
    }

      const dbHealth = await DatabaseManager.getInstance().getHealthStatus();
      const activeStorage = dbHealth.engine || "local";

      return {
        state,
        hasLeader,
        bootstrapCompleted: fileData.bootstrapCompleted || (hasLeaderInDb && fileData.leaderCreated),
        leaderEmail,
        activeStorage
      };
  }

  public async createInitialLeader(params: {
    fullName: string;
    email: string;
    password: string;
    confirmPassword?: string;
  }): Promise<{ success: boolean; token?: string; user?: any; message?: string }> {
    const status = await this.getStatus();
    
    // Rule 22: BOOTSTRAP LOCK - Once Project Leader is created, block bootstrap creation
    if (status.hasLeader) {
      recordAuditLog({
        userId: params.email || "unknown",
        userRole: "system",
        action: "BOOTSTRAP_LEADER_CREATE_DENIED",
        resource: "bootstrap/create-leader",
        status: "DENIED",
        details: { reason: "Project Leader already exists. Bootstrap locked." }
      });
      throw new Error("[SECURITY FATAL] El Project Leader ya fue creado. El proceso de bootstrap está bloqueado.");
    }

    const { fullName, email, password, confirmPassword } = params;

    if (confirmPassword && password !== confirmPassword) {
      throw new Error("Las contraseñas no coinciden.");
    }

    if (!fullName || fullName.trim().length < 3) {
      throw new Error("El nombre completo debe tener al menos 3 caracteres.");
    }

    const cleanEmail = (email || "").toLowerCase().trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      throw new Error("Formato de correo electrónico inválido.");
    }

    // Password Policy Check
    if (
      password.length < 8 ||
      password.length > 64 ||
      !/[A-Z]/.test(password) ||
      !/[a-z]/.test(password) ||
      !/[0-9]/.test(password) ||
      !/[^A-Za-z0-9]/.test(password) ||
      /\s/.test(password)
    ) {
      throw new Error("Contraseña inválida. Debe tener al menos 8 caracteres, incluir mayúscula, minúscula, número y carácter especial, sin espacios.");
    }

    const passwordHash = await hashPassword(password);
    const userId = "leader-" + Date.now();

    // 1. Save in local bootstrap file (Bootstrap Storage)
    const fileData = loadBootstrapFile();
    fileData.leaderCreated = true;
    fileData.state = "LEADER_CREATED";
    fileData.leader = {
      id: userId,
      fullName: fullName.trim(),
      email: cleanEmail,
      passwordHash,
      createdAt: new Date().toISOString()
    };
    saveBootstrapFile(fileData);

    // 2. Try saving into database if repository is accessible
    try {
      await userRepository.register({
        fullName: fullName.trim(),
        email: cleanEmail,
        passwordHash,
        role: "project_leader" // SERVER ENFORCED ROLE
      });
      await configRepository.saveConfig({
        githubToken: "",
        githubOwner: "",
        githubRepo: "",
        trelloKey: "",
        trelloToken: "",
        trelloBoardId: "",
        trelloToDoListId: "list-todo",
        trelloInProgressListId: "list-inprogress",
        trelloDoneListId: "list-done",
        leaderName: fullName.trim(),
        leaderEmail: cleanEmail,
        leaderPassword: passwordHash
      });
    } catch (e) {
      console.warn("[BootstrapService] Database save skipped during bootstrap (using local storage):", e);
    }

    const token = generateToken(userId, "project_leader", cleanEmail);

    recordAuditLog({
      userId,
      userRole: "leader",
      action: "BOOTSTRAP_PROJECT_LEADER_CREATED",
      resource: "bootstrap/create-leader",
      status: "SUCCESS",
      details: { email: cleanEmail, fullName }
    });

    return {
      success: true,
      token,
      user: {
        id: userId,
        fullName: fullName.trim(),
        email: cleanEmail,
        role: "project_leader"
      },
      message: "Project Leader inicial creado con éxito. Procede a configurar la persistencia."
    };
  }

  public async configureStorage(
    provider: string,
    info: DbConnectionInfo
  ): Promise<{ success: boolean; message: string; state: BootstrapState }> {
    const p = (provider || "sqlite").toLowerCase().trim() as DbEngineType | "json";
    
    // Test connection first
    const testResult = await DatabaseManager.getInstance().testConnection(p, info);
    if (!testResult.success) {
      throw new Error(`Prueba de conexión fallida: ${testResult.message}`);
    }

    const fileData = loadBootstrapFile();
    fileData.state = "STORAGE_CONFIGURING";
    saveBootstrapFile(fileData);

    // Switch engine or initialize
    if (p !== "json") {
      const adapter = DatabaseManager.getInstance().createAdapter(p, info);
      await adapter.connect();

      // Run migrations on target adapter
      const { MigrationEngine } = await import("../database/migrations/MigrationEngine");
      await MigrationEngine.runMigrations(adapter);

      // Migrate Leader if exists in bootstrap storage
      if (fileData.leader) {
        const existingInDb = await adapter.query("SELECT * FROM users WHERE email = ?", [fileData.leader.email]);
        if (!existingInDb || existingInDb.length === 0) {
          await adapter.execute(`
            INSERT INTO users (id, name, email, password_hash, role, is_approved, created_at, updated_at)
            VALUES (?, ?, ?, ?, 'project_leader', 1, ?, ?)
          `, [
            fileData.leader.id,
            fileData.leader.fullName,
            fileData.leader.email,
            fileData.leader.passwordHash,
            fileData.leader.createdAt,
            new Date().toISOString()
          ]);
        }
      }

      await DatabaseManager.getInstance().init({
        dbProvider: p as any,
        dbHost: info.host,
        dbPort: info.port ? String(info.port) : undefined,
        dbUser: info.user,
        dbPassword: info.password,
        dbName: info.database,
        trelloKey: "",
        trelloToken: "",
        githubToken: "",
        githubOwner: "",
        githubRepo: "",
        trelloBoardId: "",
        trelloToDoListId: "",
        trelloInProgressListId: "",
        trelloDoneListId: ""
      });
    }

    const mappedInfo = {
      host: info.host,
      port: info.port ? String(info.port) : undefined,
      user: info.user,
      password: info.password,
      database: info.database,
      filePath: info.filePath
    };

    fileData.bootstrapCompleted = true;
    fileData.state = "READY";
    fileData.storageConfig = { provider: p, ...mappedInfo };
    saveBootstrapFile(fileData);

    recordAuditLog({
      userId: fileData.leader?.id || "system",
      userRole: "leader",
      action: "BOOTSTRAP_STORAGE_CONFIGURED",
      resource: "bootstrap/configure-storage",
      status: "SUCCESS",
      details: { provider: p }
    });

    return {
      success: true,
      message: `Sistema de almacenamiento ${p.toUpperCase()} configurado e inicializado correctamente.`,
      state: "READY"
    };
  }
}

export const bootstrapService = BootstrapService.getInstance();
