import { IUserRepository, UserRecord } from "./IUserRepository";
import { DatabaseManager } from "../DatabaseManager";
import fs from "fs";
import path from "path";

const USERS_FILE = path.join(process.cwd(), "users-db.json");

function loadUsersFromFile(): UserRecord[] {
  if (fs.existsSync(USERS_FILE)) {
    try {
      const data = fs.readFileSync(USERS_FILE, "utf-8");
      return JSON.parse(data);
    } catch (e) {
      console.error("[UserRepository] Error reading users db file", e);
    }
  }
  return [];
}

function saveUsersToFile(users: UserRecord[]) {
  try {
    fs.writeFileSync(USERS_FILE, JSON.stringify(users, null, 2), "utf-8");
  } catch (e) {
    console.error("[UserRepository] Error writing users db file", e);
  }
}

export class UserRepository implements IUserRepository {
  private getAdapter() {
    return DatabaseManager.getInstance().getAdapter();
  }

  async register(user: Omit<UserRecord, "id">): Promise<UserRecord> {
    const id = Math.random().toString(36).substring(2, 11);
    const newUser: UserRecord = { ...user, id, isApproved: true };

    // Always maintain local JSON fallback
    const users = loadUsersFromFile();
    const existingIndex = users.findIndex(u => u.email.toLowerCase().trim() === user.email.toLowerCase().trim());
    if (existingIndex >= 0) {
      users[existingIndex] = newUser;
    } else {
      users.push(newUser);
    }
    saveUsersToFile(users);

    const adapter = this.getAdapter();
    if (adapter && adapter.isConnected()) {
      try {
        const isApprovedVal = user.isApproved ? 1 : 1;
        await adapter.execute(
          `INSERT INTO users (id, name, email, password_hash, role, is_approved)
           VALUES (?, ?, ?, ?, ?, ?)`,
          [id, user.fullName, user.email, user.passwordHash || null, user.role, isApprovedVal]
        );
      } catch (err: any) {
        console.error("[UserRepository] Error inserting user into DB adapter:", err.message);
      }
    }

    return newUser;
  }

  async login(email: string): Promise<UserRecord | null> {
    return this.findByEmail(email);
  }

  async findByEmail(email: string): Promise<UserRecord | null> {
    const cleanEmail = email.toLowerCase().trim();
    const adapter = this.getAdapter();

    if (adapter && adapter.isConnected()) {
      try {
        const rows = await adapter.query<any>(
          "SELECT id, name as fullName, email, password_hash as passwordHash, role, is_approved as isApproved, avatar_url as avatarUrl, specialty, status, favorite_ide as favoriteIde FROM users WHERE LOWER(TRIM(email)) = LOWER(TRIM(?))",
          [cleanEmail]
        );
        if (rows && rows.length > 0) {
          const row = rows[0];
          return {
            id: row.id || row.ID,
            fullName: row.fullName || row.FULLNAME || row.name,
            email: row.email || row.EMAIL,
            passwordHash: row.passwordHash || row.PASSWORDHASH || row.password_hash,
            role: (row.role || row.ROLE) as 'project_leader' | 'developer',
            isApproved: row.isApproved === 1 || row.isApproved === true || row.ISAPPROVED === 1,
            avatarUrl: row.avatarUrl || row.avatar_url,
            specialty: row.specialty,
            status: row.status,
            favoriteIde: row.favoriteIde || row.favorite_ide
          };
        }
      } catch (err: any) {
        console.error("[UserRepository] Error findByEmail in DB adapter:", err.message);
      }
    }

    // Fallback file
    const users = loadUsersFromFile();
    const user = users.find(u => u.email.toLowerCase().trim() === cleanEmail);
    return user || null;
  }

  async findById(id: string): Promise<UserRecord | null> {
    if (!id) return null;
    const adapter = this.getAdapter();

    if (adapter && adapter.isConnected()) {
      try {
        const rows = await adapter.query<any>(
          "SELECT id, name as fullName, email, password_hash as passwordHash, role, is_approved as isApproved, avatar_url as avatarUrl, specialty, status, favorite_ide as favoriteIde FROM users WHERE id = ?",
          [id]
        );
        if (rows && rows.length > 0) {
          const row = rows[0];
          return {
            id: row.id,
            fullName: row.fullName || row.name,
            email: row.email,
            passwordHash: row.passwordHash || row.password_hash,
            role: row.role as 'project_leader' | 'developer',
            isApproved: row.isApproved === 1 || row.isApproved === true,
            avatarUrl: row.avatarUrl || row.avatar_url,
            specialty: row.specialty,
            status: row.status,
            favoriteIde: row.favoriteIde || row.favorite_ide
          };
        }
      } catch (err: any) {
        console.error("[UserRepository] Error findById in DB adapter:", err.message);
      }
    }

    const users = loadUsersFromFile();
    return users.find(u => u.id === id) || null;
  }

  async emailExists(email: string): Promise<boolean> {
    const user = await this.findByEmail(email);
    return user !== null;
  }

  async updatePassword(email: string, passwordHash: string): Promise<void> {
    const cleanEmail = email.toLowerCase().trim();

    // Local file fallback update
    const users = loadUsersFromFile();
    const index = users.findIndex(u => u.email.toLowerCase().trim() === cleanEmail);
    if (index >= 0) {
      users[index].passwordHash = passwordHash;
      saveUsersToFile(users);
    }

    const adapter = this.getAdapter();
    if (adapter && adapter.isConnected()) {
      await adapter.execute(
        "UPDATE users SET password_hash = ? WHERE LOWER(TRIM(email)) = LOWER(TRIM(?))",
        [passwordHash, cleanEmail]
      );
    }
  }

  async updateLastLogin(email: string): Promise<void> {
    const cleanEmail = email.toLowerCase().trim();
    const adapter = this.getAdapter();
    if (adapter && adapter.isConnected()) {
      await adapter.execute(
        "UPDATE users SET updated_at = ? WHERE LOWER(TRIM(email)) = LOWER(TRIM(?))",
        [new Date().toISOString(), cleanEmail]
      );
    }
  }

  async getAllUsers(): Promise<UserRecord[]> {
    const adapter = this.getAdapter();
    if (adapter && adapter.isConnected()) {
      try {
        const rows = await adapter.query<any>("SELECT id, name as fullName, email, password_hash as passwordHash, role, is_approved as isApproved FROM users");
        return rows.map(r => ({
          id: r.id,
          fullName: r.fullName || r.name,
          email: r.email,
          passwordHash: r.passwordHash || r.password_hash,
          role: r.role,
          isApproved: r.isApproved === 1 || r.isApproved === true
        }));
      } catch (e) {}
    }
    return loadUsersFromFile();
  }

  async findAll(): Promise<UserRecord[]> {
    return this.getAllUsers();
  }

  async findLeaders(): Promise<UserRecord[]> {
    const users = await this.getAllUsers();
    return users.filter(u => u.role === "project_leader" || (u as any).role === "leader");
  }

  async updateApprovalStatus(userId: string, isApproved: boolean): Promise<void> {
    const users = loadUsersFromFile();
    const idx = users.findIndex(u => u.id === userId);
    if (idx !== -1) {
      users[idx].isApproved = isApproved;
      saveUsersToFile(users);
    }

    const adapter = this.getAdapter();
    if (adapter && adapter.isConnected()) {
      try {
        await adapter.execute(
          "UPDATE users SET is_approved = ? WHERE id = ?",
          [isApproved ? 1 : 0, userId]
        );
      } catch (err: any) {
        console.error("[UserRepository] Error updating approval status in DB:", err.message);
      }
    }
  }
}
