import fs from "fs";
import path from "path";
import { identityService } from "../identity/IdentityService";
import { authenticationService } from "../identity/AuthenticationService";
import { applicationStore } from "../application/ApplicationStore";
import { recordAuditLog } from "./securityService";
import { DbConnectionInfo } from "../database/DatabaseAdapter";
import { configRepository, userRepository } from "../database/repositories";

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
    identityReady: boolean;
  }> {
    const fileData = loadBootstrapFile();
    
    // Check if leader exists in Identity Layer
    const hasLeaderInIdentity = await identityService.hasProjectLeader();
    const leaders = await identityService.findLeaders();
    let leaderEmail = leaders.length > 0 ? leaders[0].email : fileData.leader?.email;

    const hasLeader = fileData.leaderCreated || hasLeaderInIdentity;
    let state: BootstrapState = fileData.state;

    if (hasLeader && fileData.bootstrapCompleted) {
      state = "READY";
    } else if (hasLeader && !fileData.bootstrapCompleted) {
      state = "LEADER_CREATED";
    } else if (!hasLeader) {
      state = "UNINITIALIZED";
    }

    const appStatus = await applicationStore.getStatus();
    const activeStorage = appStatus.provider || "local";

    return {
      state,
      hasLeader,
      bootstrapCompleted: fileData.bootstrapCompleted || (hasLeaderInIdentity && fileData.leaderCreated),
      leaderEmail,
      activeStorage,
      identityReady: identityService.isReady()
    };
  }

  public async createInitialLeader(params: {
    fullName: string;
    email: string;
    password: string;
    confirmPassword?: string;
  }): Promise<{ success: boolean; token?: string; user?: any; message?: string }> {
    const status = await this.getStatus();
    
    // Rule: BOOTSTRAP LOCK - Once Project Leader is created, block bootstrap creation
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

    const passwordHash = await authenticationService.hashPassword(password);
    const userId = "leader-" + Date.now();

    // 1. Create in Identity Layer
    const createdUser = await identityService.createUser({
      id: userId,
      name: fullName.trim(),
      email: cleanEmail,
      passwordHash,
      role: "PROJECT_LEADER",
      isApproved: true
    });

    // 2. Save in local bootstrap file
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

    // 3. Keep repository in sync for compatibility
    try {
      await userRepository.register({
        fullName: fullName.trim(),
        email: cleanEmail,
        passwordHash,
        role: "project_leader"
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
      console.warn("[BootstrapService] Warning writing to config repository during bootstrap:", e);
    }

    const token = authenticationService.generateToken(userId, "project_leader", cleanEmail);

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
      message: "Project Leader inicial creado con éxito en la capa de identidad independiente. Procede a configurar la base de datos de la aplicación."
    };
  }

  public async configureStorage(
    provider: string,
    info: DbConnectionInfo
  ): Promise<{ success: boolean; message: string; state: BootstrapState }> {
    const p = (provider || "sqlite").toLowerCase().trim();
    
    // Test connection first if external DB
    if (p !== "local" && p !== "json") {
      const testResult = await applicationStore.test(p, info);
      if (!testResult.success) {
        throw new Error(`Prueba de conexión fallida: ${testResult.message}`);
      }
    }

    const fileData = loadBootstrapFile();
    fileData.state = "STORAGE_CONFIGURING";
    saveBootstrapFile(fileData);

    // Configure ApplicationStore
    const configResult = await applicationStore.configure(p === "local" ? "sqlite" : p, info);
    if (!configResult.success) {
      throw new Error(`Error configurando motor de base de datos: ${configResult.message}`);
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
      message: `Capa de datos de aplicación (${p.toUpperCase()}) configurada exitosamente.`,
      state: "READY"
    };
  }
}

export const bootstrapService = BootstrapService.getInstance();
