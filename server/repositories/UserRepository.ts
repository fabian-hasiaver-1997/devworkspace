import { isDbConnected, getPool } from "../db";
import fs from "fs";
import path from "path";

export interface User {
  id: string;
  fullName: string;
  email: string;
  passwordHash: string;
  role: 'project_leader' | 'developer';
  isApproved?: boolean;
  lastLogin?: Date;
}

export interface UserRepository {
  register(user: Omit<User, 'id'>): Promise<User>;
  login(email: string): Promise<User | null>;
  findByEmail(email: string): Promise<User | null>;
  emailExists(email: string): Promise<boolean>;
  updatePassword(email: string, passwordHash: string): Promise<void>;
  updateLastLogin(email: string): Promise<void>;
}

const USERS_FILE = path.join(process.cwd(), "users-db.json");

function loadUsersFromFile(): User[] {
  if (fs.existsSync(USERS_FILE)) {
    try {
      const data = fs.readFileSync(USERS_FILE, "utf-8");
      return JSON.parse(data);
    } catch (e) {
      console.error("[UserRepository] Error reading users db file, returning empty list", e);
    }
  }
  return [];
}

function saveUsersToFile(users: User[]) {
  try {
    fs.writeFileSync(USERS_FILE, JSON.stringify(users, null, 2), "utf-8");
  } catch (e) {
    console.error("[UserRepository] Error writing users db file", e);
  }
}

// MySQL-only implementation with smooth local JSON file fallback for development/sandbox mode
export class InMemoryUserRepository implements UserRepository {
  async register(user: Omit<User, 'id'>): Promise<User> {
    const id = Math.random().toString(36).substring(2, 11);
    const isApproved = 1; // Auto-approve everyone so that it's a fully functional instant-activation experience
    const newUser: User = { ...user, id, isApproved: true };

    if (!isDbConnected()) {
      console.warn("⚠️ [UserRepository] MySQL not connected. Storing registered user in local JSON fallback.");
      const users = loadUsersFromFile();
      users.push(newUser);
      saveUsersToFile(users);
      return newUser;
    }

    try {
      const pool = getPool();
      await pool.query(
        "INSERT INTO users (id, name, email, password_hash, role, is_approved) VALUES (?, ?, ?, ?, ?, ?)",
        [id, user.fullName, user.email, user.passwordHash, user.role, isApproved]
      );
      console.log(`[UserRepository] User registered in MySQL: ${user.email}`);
      return newUser;
    } catch (err: any) {
      console.error("[DB UserRepository] Error registering user in MySQL:", err);
      throw new Error(`Error al registrar en la base de datos MySQL: ${err.message}`);
    }
  }

  async login(email: string): Promise<User | null> {
    return this.findByEmail(email);
  }

  async findByEmail(email: string): Promise<User | null> {
    const cleanEmail = email.toLowerCase().trim();
    if (!isDbConnected()) {
      console.warn("⚠️ [UserRepository] MySQL not connected. Searching user in local JSON fallback.");
      const users = loadUsersFromFile();
      const user = users.find(u => u.email.toLowerCase().trim() === cleanEmail);
      return user || null;
    }

    try {
      const pool = getPool();
      const [rows]: any = await pool.query(
        "SELECT id, name as fullName, email, password_hash as passwordHash, role, is_approved as isApproved FROM users WHERE LOWER(TRIM(email)) = LOWER(TRIM(?))",
        [cleanEmail]
      );
      if (rows && rows.length > 0) {
        const row = rows[0];
        return {
          id: row.id,
          fullName: row.fullName,
          email: row.email,
          passwordHash: row.passwordHash,
          role: row.role as 'project_leader' | 'developer',
          isApproved: row.isApproved === 1 || row.isApproved === true
        };
      }
      return null;
    } catch (err: any) {
      console.error("[DB UserRepository] Error findByEmail in MySQL:", err);
      throw new Error(`Error en la base de datos al buscar usuario: ${err.message}`);
    }
  }

  async emailExists(email: string): Promise<boolean> {
    const user = await this.findByEmail(email);
    return user !== null;
  }

  async updatePassword(email: string, passwordHash: string): Promise<void> {
    const cleanEmail = email.toLowerCase().trim();
    if (!isDbConnected()) {
      console.warn("⚠️ [UserRepository] MySQL not connected. Updating password in local JSON fallback.");
      const users = loadUsersFromFile();
      const index = users.findIndex(u => u.email.toLowerCase().trim() === cleanEmail);
      if (index >= 0) {
        users[index].passwordHash = passwordHash;
        saveUsersToFile(users);
      }
      return;
    }

    try {
      const pool = getPool();
      await pool.query(
        "UPDATE users SET password_hash = ? WHERE LOWER(TRIM(email)) = LOWER(TRIM(?))",
        [passwordHash, cleanEmail]
      );
      return;
    } catch (err: any) {
      console.error("[DB UserRepository] Error updatePassword in MySQL:", err);
      throw new Error(`Error al actualizar la contraseña: ${err.message}`);
    }
  }

  async updateLastLogin(email: string): Promise<void> {
    const cleanEmail = email.toLowerCase().trim();
    if (!isDbConnected()) {
      console.warn("⚠️  [UserRepository] MySQL not connected. Skipping updateLastLogin.");
      return;
    }

    try {
      const pool = getPool();
      await pool.query(
        "UPDATE users SET updated_at = NOW() WHERE LOWER(TRIM(email)) = LOWER(TRIM(?))",
        [cleanEmail]
      );
      return;
    } catch (err: any) {
      console.error("[DB UserRepository] Error updateLastLogin in MySQL:", err);
    }
  }
}

