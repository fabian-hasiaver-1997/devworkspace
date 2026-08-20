import fs from "fs";
import path from "path";
import { IdentityStore } from "./IdentityStore";
import { User, normalizeRole } from "./types";
import { SqliteAdapter } from "../database/drivers/sqlite/SqliteAdapter";

const IDENTITY_SQLITE_PATH = path.join(process.cwd(), "identity-sqlite.db");
const BACKUP_FILE = path.join(process.cwd(), "identity-users.json");

export class LocalIdentityStore implements IdentityStore {
  private adapter: SqliteAdapter | null = null;
  private memoryCache: Map<string, User> = new Map();
  private initialized = false;

  constructor() {
    this.initSync();
  }

  private initSync(): void {
    try {
      if (fs.existsSync(BACKUP_FILE)) {
        const raw = fs.readFileSync(BACKUP_FILE, "utf-8");
        const list: User[] = JSON.parse(raw);
        for (const u of list) {
          this.memoryCache.set(u.email.toLowerCase().trim(), u);
        }
      }
    } catch (e) {
      console.warn("[LocalIdentityStore] Warning reading initial backup cache:", e);
    }
  }

  public async init(): Promise<void> {
    if (this.initialized && this.adapter && this.adapter.isConnected()) {
      return;
    }

    try {
      this.adapter = new SqliteAdapter({ filePath: IDENTITY_SQLITE_PATH });
      await this.adapter.connect();
      await this.adapter.execute(`
        CREATE TABLE IF NOT EXISTS identity_users (
          id VARCHAR(100) PRIMARY KEY,
          name VARCHAR(255) NOT NULL,
          email VARCHAR(255) NOT NULL UNIQUE,
          password_hash VARCHAR(255) NULL,
          role VARCHAR(50) DEFAULT 'DEVELOPER',
          status VARCHAR(50) DEFAULT 'active',
          is_approved INTEGER DEFAULT 1,
          avatar_url VARCHAR(500) NULL,
          specialty VARCHAR(100) DEFAULT 'Fullstack',
          favorite_ide VARCHAR(50) DEFAULT 'vscode',
          created_at VARCHAR(100) NULL,
          updated_at VARCHAR(100) NULL
        );
      `);

      // Populate database from memory cache if database was freshly created
      const rows = await this.adapter.query<any>("SELECT COUNT(*) as cnt FROM identity_users");
      const count = rows[0]?.cnt || 0;
      if (count === 0 && this.memoryCache.size > 0) {
        for (const user of this.memoryCache.values()) {
          await this.adapter.execute(
            `INSERT INTO identity_users (id, name, email, password_hash, role, status, is_approved, avatar_url, specialty, favorite_ide, created_at, updated_at)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            [
              user.id,
              user.name,
              user.email,
              user.passwordHash || null,
              user.role,
              user.status,
              user.isApproved ? 1 : 0,
              user.avatarUrl || null,
              user.specialty || null,
              user.favoriteIde || null,
              user.createdAt,
              user.updatedAt
            ]
          );
        }
      }

      this.initialized = true;
    } catch (err: any) {
      console.warn("[LocalIdentityStore] SQLite auto-recovery in effect:", err.message);
      this.initialized = true; // Still ready via memory cache + JSON backup
    }
  }

  private saveBackup(): void {
    try {
      const list = Array.from(this.memoryCache.values());
      fs.writeFileSync(BACKUP_FILE, JSON.stringify(list, null, 2), "utf-8");
    } catch (e) {
      console.error("[LocalIdentityStore] Error saving identity backup file:", e);
    }
  }

  public isReady(): boolean {
    return true; // Always ready through local tier
  }

  public async createUser(userData: Omit<User, "id"> & { id?: string }): Promise<User> {
    await this.init();
    const id = userData.id || ("user-" + Date.now() + "-" + Math.random().toString(36).substring(2, 7));
    const cleanEmail = userData.email.toLowerCase().trim();
    const now = new Date().toISOString();

    const user: User = {
      id,
      name: userData.name.trim(),
      email: cleanEmail,
      passwordHash: userData.passwordHash,
      role: normalizeRole(userData.role),
      status: userData.status || "active",
      isApproved: userData.isApproved !== undefined ? userData.isApproved : true,
      avatarUrl: userData.avatarUrl,
      specialty: userData.specialty || "Fullstack",
      favoriteIde: userData.favoriteIde || "vscode",
      createdAt: userData.createdAt || now,
      updatedAt: userData.updatedAt || now
    };

    this.memoryCache.set(cleanEmail, user);
    this.saveBackup();

    if (this.adapter && this.adapter.isConnected()) {
      try {
        await this.adapter.execute(
          `INSERT OR REPLACE INTO identity_users (id, name, email, password_hash, role, status, is_approved, avatar_url, specialty, favorite_ide, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            user.id,
            user.name,
            user.email,
            user.passwordHash || null,
            user.role,
            user.status,
            user.isApproved ? 1 : 0,
            user.avatarUrl || null,
            user.specialty || null,
            user.favoriteIde || null,
            user.createdAt,
            user.updatedAt
          ]
        );
      } catch (e: any) {
        console.warn("[LocalIdentityStore] DB sync warning during createUser:", e.message);
      }
    }

    return user;
  }

  public async findUserByEmail(email: string): Promise<User | null> {
    if (!email) return null;
    await this.init();
    const cleanEmail = email.toLowerCase().trim();

    if (this.adapter && this.adapter.isConnected()) {
      try {
        const rows = await this.adapter.query<any>(
          "SELECT * FROM identity_users WHERE LOWER(TRIM(email)) = ?",
          [cleanEmail]
        );
        if (rows && rows.length > 0) {
          const r = rows[0];
          const user: User = {
            id: r.id,
            name: r.name,
            email: r.email,
            passwordHash: r.password_hash,
            role: normalizeRole(r.role),
            status: r.status || "active",
            isApproved: r.is_approved === 1 || r.is_approved === true,
            avatarUrl: r.avatar_url,
            specialty: r.specialty,
            favoriteIde: r.favorite_ide,
            createdAt: r.created_at || new Date().toISOString(),
            updatedAt: r.updated_at || new Date().toISOString()
          };
          this.memoryCache.set(cleanEmail, user);
          return user;
        }
      } catch (e: any) {
        console.warn("[LocalIdentityStore] DB query warning findUserByEmail:", e.message);
      }
    }

    return this.memoryCache.get(cleanEmail) || null;
  }

  public async findUserById(id: string): Promise<User | null> {
    if (!id) return null;
    await this.init();

    if (this.adapter && this.adapter.isConnected()) {
      try {
        const rows = await this.adapter.query<any>(
          "SELECT * FROM identity_users WHERE id = ?",
          [id]
        );
        if (rows && rows.length > 0) {
          const r = rows[0];
          return {
            id: r.id,
            name: r.name,
            email: r.email,
            passwordHash: r.password_hash,
            role: normalizeRole(r.role),
            status: r.status || "active",
            isApproved: r.is_approved === 1 || r.is_approved === true,
            avatarUrl: r.avatar_url,
            specialty: r.specialty,
            favoriteIde: r.favorite_ide,
            createdAt: r.created_at || new Date().toISOString(),
            updatedAt: r.updated_at || new Date().toISOString()
          };
        }
      } catch (e: any) {
        console.warn("[LocalIdentityStore] DB query warning findUserById:", e.message);
      }
    }

    for (const u of this.memoryCache.values()) {
      if (u.id === id) return u;
    }
    return null;
  }

  public async updateUser(id: string, data: Partial<User>): Promise<User> {
    const existing = await this.findUserById(id);
    if (!existing) {
      throw new Error(`Usuario con id '${id}' no encontrado.`);
    }

    const updated: User = {
      ...existing,
      ...data,
      role: data.role ? normalizeRole(data.role) : existing.role,
      updatedAt: new Date().toISOString()
    };

    this.memoryCache.set(updated.email.toLowerCase().trim(), updated);
    this.saveBackup();

    if (this.adapter && this.adapter.isConnected()) {
      try {
        await this.adapter.execute(
          `UPDATE identity_users SET name = ?, role = ?, status = ?, is_approved = ?, avatar_url = ?, specialty = ?, favorite_ide = ?, password_hash = ?, updated_at = ? WHERE id = ?`,
          [
            updated.name,
            updated.role,
            updated.status,
            updated.isApproved ? 1 : 0,
            updated.avatarUrl || null,
            updated.specialty || null,
            updated.favoriteIde || null,
            updated.passwordHash || null,
            updated.updatedAt,
            id
          ]
        );
      } catch (e: any) {
        console.warn("[LocalIdentityStore] Error updating user in DB:", e.message);
      }
    }

    return updated;
  }

  public async deleteUser(id: string): Promise<void> {
    await this.init();
    const existing = await this.findUserById(id);
    if (existing) {
      this.memoryCache.delete(existing.email.toLowerCase().trim());
      this.saveBackup();
    }

    if (this.adapter && this.adapter.isConnected()) {
      try {
        await this.adapter.execute("DELETE FROM identity_users WHERE id = ?", [id]);
      } catch (e: any) {
        console.warn("[LocalIdentityStore] Error deleting user in DB:", e.message);
      }
    }
  }

  public async countProjectLeaders(): Promise<number> {
    await this.init();
    if (this.adapter && this.adapter.isConnected()) {
      try {
        const rows = await this.adapter.query<any>(
          "SELECT COUNT(*) as count FROM identity_users WHERE role = 'PROJECT_LEADER' OR role = 'project_leader' OR role = 'leader'"
        );
        if (rows && rows[0]) {
          return Number(rows[0].count || rows[0].COUNT || 0);
        }
      } catch (e) {}
    }

    let count = 0;
    for (const u of this.memoryCache.values()) {
      if (u.role === "PROJECT_LEADER") count++;
    }
    return count;
  }

  public async getAllUsers(): Promise<User[]> {
    await this.init();
    if (this.adapter && this.adapter.isConnected()) {
      try {
        const rows = await this.adapter.query<any>("SELECT * FROM identity_users");
        if (rows && rows.length > 0) {
          return rows.map(r => ({
            id: r.id,
            name: r.name,
            email: r.email,
            passwordHash: r.password_hash,
            role: normalizeRole(r.role),
            status: r.status || "active",
            isApproved: r.is_approved === 1 || r.is_approved === true,
            avatarUrl: r.avatar_url,
            specialty: r.specialty,
            favoriteIde: r.favorite_ide,
            createdAt: r.created_at || new Date().toISOString(),
            updatedAt: r.updated_at || new Date().toISOString()
          }));
        }
      } catch (e) {}
    }

    return Array.from(this.memoryCache.values());
  }

  public async updatePassword(email: string, passwordHash: string): Promise<void> {
    const cleanEmail = email.toLowerCase().trim();
    const user = await this.findUserByEmail(cleanEmail);
    if (user) {
      await this.updateUser(user.id, { passwordHash });
    }
  }

  public async updateLastLogin(email: string): Promise<void> {
    const cleanEmail = email.toLowerCase().trim();
    const user = await this.findUserByEmail(cleanEmail);
    if (user) {
      await this.updateUser(user.id, { updatedAt: new Date().toISOString() });
    }
  }

  public async updateApprovalStatus(userId: string, isApproved: boolean): Promise<void> {
    await this.updateUser(userId, { isApproved, status: isApproved ? "active" : "pending" });
  }
}

export const localIdentityStore = new LocalIdentityStore();
