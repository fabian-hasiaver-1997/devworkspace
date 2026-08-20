import { DatabaseAdapter, DbConnectionInfo, DbEngineType } from "../database/DatabaseAdapter";
import { DatabaseManager } from "../database/DatabaseManager";
import {
  ITaskRepository,
  IWorkerRepository,
  IConfigRepository,
  IAuditRepository,
  IMessageRepository,
  IBranchRepository,
  taskRepository,
  workerRepository,
  configRepository,
  auditRepository,
  messageRepository,
  branchRepository
} from "../database/repositories";

export type ApplicationDbStatus = "ready" | "not_configured" | "unavailable";

export interface ApplicationStoreStatus {
  status: ApplicationDbStatus;
  configured: boolean;
  connected: boolean;
  provider: string;
  version?: string;
  error?: string;
}

export interface ApplicationStore {
  tasks: ITaskRepository;
  teams: IWorkerRepository;
  repositories: IBranchRepository;
  settings: IConfigRepository;
  auditLogs: IAuditRepository;
  messages: IMessageRepository;
  isConfigured(): boolean;
  isConnected(): boolean;
  getProvider(): string;
  getStatus(): Promise<ApplicationStoreStatus>;
  configure(provider: string, info: DbConnectionInfo): Promise<{ success: boolean; message: string }>;
  test(provider: string, info: DbConnectionInfo): Promise<{ success: boolean; message: string; version?: string }>;
}

export class DefaultApplicationStore implements ApplicationStore {
  private static instance: DefaultApplicationStore | null = null;
  private dbManager = DatabaseManager.getInstance();
  private configured = false;
  private provider = "sqlite";

  public tasks: ITaskRepository = taskRepository;
  public teams: IWorkerRepository = workerRepository;
  public repositories: IBranchRepository = branchRepository;
  public settings: IConfigRepository = configRepository;
  public auditLogs: IAuditRepository = auditRepository;
  public messages: IMessageRepository = messageRepository;

  public static getInstance(): DefaultApplicationStore {
    if (!DefaultApplicationStore.instance) {
      DefaultApplicationStore.instance = new DefaultApplicationStore();
    }
    return DefaultApplicationStore.instance;
  }

  public isConfigured(): boolean {
    return this.configured || this.dbManager.isConnected();
  }

  public isConnected(): boolean {
    return this.dbManager.isConnected();
  }

  public getProvider(): string {
    return this.provider;
  }

  public setProvider(p: string) {
    this.provider = p;
    this.configured = true;
  }

  public async getStatus(): Promise<ApplicationStoreStatus> {
    const isConn = this.isConnected();
    if (!isConn && !this.configured) {
      return {
        status: "not_configured",
        configured: false,
        connected: false,
        provider: this.provider
      };
    }

    if (!isConn) {
      return {
        status: "unavailable",
        configured: true,
        connected: false,
        provider: this.provider,
        error: "Application database connection lost or unavailable"
      };
    }

    const health = await this.dbManager.getHealthStatus();
    return {
      status: "ready",
      configured: true,
      connected: health.connected,
      provider: (health.engine as string) || this.provider,
      version: health.version
    };
  }

  public async configure(provider: string, info: DbConnectionInfo): Promise<{ success: boolean; message: string }> {
    this.provider = provider;
    this.configured = true;
    return await this.dbManager.switchEngineWithMigration(provider as DbEngineType, info);
  }

  public async test(provider: string, info: DbConnectionInfo): Promise<{ success: boolean; message: string; version?: string }> {
    return await this.dbManager.testConnection(provider, info);
  }
}

export const applicationStore = DefaultApplicationStore.getInstance();
