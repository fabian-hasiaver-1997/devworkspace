import { IdentityStore } from "./IdentityStore";
import { localIdentityStore } from "./LocalIdentityStore";
import { User, UserRole, normalizeRole } from "./types";

export class IdentityService {
  private static instance: IdentityService | null = null;
  private currentStore: IdentityStore = localIdentityStore;

  public static getInstance(): IdentityService {
    if (!IdentityService.instance) {
      IdentityService.instance = new IdentityService();
    }
    return IdentityService.instance;
  }

  public getStore(): IdentityStore {
    return this.currentStore;
  }

  public setStore(store: IdentityStore): void {
    this.currentStore = store;
  }

  public isReady(): boolean {
    return this.currentStore.isReady();
  }

  public async countProjectLeaders(): Promise<number> {
    return await this.currentStore.countProjectLeaders();
  }

  public async hasProjectLeader(): Promise<boolean> {
    const count = await this.countProjectLeaders();
    return count > 0;
  }

  public async findByEmail(email: string): Promise<User | null> {
    if (!email) return null;
    return await this.currentStore.findUserByEmail(email.toLowerCase().trim());
  }

  public async findById(id: string): Promise<User | null> {
    if (!id) return null;
    return await this.currentStore.findUserById(id);
  }

  public async createUser(data: {
    name: string;
    email: string;
    passwordHash?: string;
    role: UserRole;
    isApproved?: boolean;
    avatarUrl?: string;
    specialty?: string;
    favoriteIde?: string;
    id?: string;
  }): Promise<User> {
    const cleanEmail = data.email.toLowerCase().trim();
    const existing = await this.findByEmail(cleanEmail);
    if (existing) {
      throw new Error(`El usuario con correo '${cleanEmail}' ya existe.`);
    }

    const normalizedRole = normalizeRole(data.role);

    return await this.currentStore.createUser({
      id: data.id,
      name: data.name.trim(),
      email: cleanEmail,
      passwordHash: data.passwordHash,
      role: normalizedRole,
      status: data.isApproved !== false ? "active" : "pending",
      isApproved: data.isApproved !== false,
      avatarUrl: data.avatarUrl,
      specialty: data.specialty || "Fullstack",
      favoriteIde: data.favoriteIde || "vscode",
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    });
  }

  public async updateUser(id: string, data: Partial<User>): Promise<User> {
    return await this.currentStore.updateUser(id, data);
  }

  public async updatePassword(email: string, passwordHash: string): Promise<void> {
    await this.currentStore.updatePassword(email, passwordHash);
  }

  public async updateLastLogin(email: string): Promise<void> {
    await this.currentStore.updateLastLogin(email);
  }

  public async updateApprovalStatus(userId: string, isApproved: boolean): Promise<void> {
    await this.currentStore.updateApprovalStatus(userId, isApproved);
  }

  public async emailExists(email: string): Promise<boolean> {
    const user = await this.findByEmail(email);
    return user !== null;
  }

  public async findAll(): Promise<User[]> {
    return await this.getAllUsers();
  }

  public async getAllUsers(): Promise<User[]> {
    return await this.currentStore.getAllUsers();
  }

  public async findLeaders(): Promise<User[]> {
    const users = await this.getAllUsers();
    return users.filter(u => u.role === "PROJECT_LEADER");
  }

  public async findDevelopers(): Promise<User[]> {
    const users = await this.getAllUsers();
    return users.filter(u => u.role === "DEVELOPER");
  }
}

export const identityService = IdentityService.getInstance();
