import { UserRole, normalizeRole, User } from "./types";

export type RoleOrUser = string | UserRole | { role?: string | UserRole } | null | undefined;

function extractRole(target: RoleOrUser): string {
  if (!target) return "DEVELOPER";
  if (typeof target === "string") return target;
  if (typeof target === "object" && target.role) {
    return String(target.role);
  }
  return "DEVELOPER";
}

export class AuthorizationService {
  private static instance: AuthorizationService | null = null;

  public static getInstance(): AuthorizationService {
    if (!AuthorizationService.instance) {
      AuthorizationService.instance = new AuthorizationService();
    }
    return AuthorizationService.instance;
  }

  public isProjectLeader(target: RoleOrUser): boolean {
    const r = extractRole(target);
    return normalizeRole(r) === "PROJECT_LEADER";
  }

  public isDeveloper(target: RoleOrUser): boolean {
    const r = extractRole(target);
    return normalizeRole(r) === "DEVELOPER";
  }

  public canConfigureDatabase(target: RoleOrUser): boolean {
    return this.isProjectLeader(target);
  }

  public canApproveDevelopers(target: RoleOrUser): boolean {
    return this.isProjectLeader(target);
  }

  public canMigrateStorage(target: RoleOrUser): boolean {
    return this.isProjectLeader(target);
  }

  public canManageProjects(target: RoleOrUser): boolean {
    return this.isProjectLeader(target);
  }

  public canAccessAuditLogs(target: RoleOrUser): boolean {
    return this.isProjectLeader(target);
  }

  public canViewTasks(target: RoleOrUser): boolean {
    return this.isProjectLeader(target) || this.isDeveloper(target);
  }

  public canCommitCode(target: RoleOrUser): boolean {
    return this.isProjectLeader(target) || this.isDeveloper(target);
  }
}

export const authorizationService = AuthorizationService.getInstance();
