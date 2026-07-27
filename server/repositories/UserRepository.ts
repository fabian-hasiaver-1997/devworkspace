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

    // Always maintain local JSON fallback in sync
    const users = loadUsersFromFile();
    const existingIndex = users.findIndex(u => u.email.toLowerCase().trim() === user.email.toLowerCase().trim());
    if (existingIndex >= 0) {
      users[existingIndex] = newUser;
    } else {
      users.push(newUser);
    }
    saveUsersToFile(users);

    if (isDbConnected()) {
      try {
        const pool = getPool();
        await pool.query(
          `INSERT INTO users (id, name, email, password_hash, role, is_approved) 
           VALUES (?, ?, ?, ?, ?, ?)
           ON DUPLICATE KEY UPDATE
             name = VALUES(name),
             password_hash = VALUES(password_hash),
             role = VALUES(role),
             is_approved = VALUES(is_approved)`,
          [id, user.fullName, user.email, user.passwordHash, user.role, isApproved]
        );
        console.log(`[UserRepository] User registered in MySQL in real-time: ${user.email}`);
      } catch (err: any) {
        console.error("[DB UserRepository] Error registering user in MySQL:", err);
      }
    }

    return newUser;
  }

  async login(email: string): Promise<User | null> {
    return this.findByEmail(email);
  }

  async findByEmail(email: string): Promise<User | null> {
    const cleanEmail = email.toLowerCase().trim();

    if (isDbConnected()) {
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
      } catch (err: any) {
        console.error("[DB UserRepository] Error findByEmail in MySQL:", err);
      }
    }

    // Fallback to local file
    const users = loadUsersFromFile();
    const user = users.find(u => u.email.toLowerCase().trim() === cleanEmail);

    // If found in local file but MySQL is connected and missing this user, insert them into MySQL now
    if (user && isDbConnected()) {
      try {
        const pool = getPool();
        await pool.query(
          `INSERT INTO users (id, name, email, password_hash, role, is_approved) 
           VALUES (?, ?, ?, ?, ?, ?)
           ON DUPLICATE KEY UPDATE
             name = VALUES(name),
             password_hash = COALESCE(users.password_hash, VALUES(password_hash)),
             role = VALUES(role),
             is_approved = VALUES(is_approved)`,
          [user.id, user.fullName, user.email, user.passwordHash, user.role, user.isApproved ? 1 : 0]
        );
      } catch (err) {
        console.error("[DB UserRepository] Error auto-syncing user to MySQL:", err);
      }
    }

    return user || null;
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

    if (isDbConnected()) {
      try {
        const pool = getPool();
        await pool.query(
          "UPDATE users SET password_hash = ? WHERE LOWER(TRIM(email)) = LOWER(TRIM(?))",
          [passwordHash, cleanEmail]
        );
      } catch (err: any) {
        console.error("[DB UserRepository] Error updatePassword in MySQL:", err);
        throw new Error(`Error al actualizar la contraseña en MySQL: ${err.message}`);
      }
    }
  }

  async updateLastLogin(email: string): Promise<void> {
    const cleanEmail = email.toLowerCase().trim();
    if (isDbConnected()) {
      try {
        const pool = getPool();
        await pool.query(
          "UPDATE users SET updated_at = NOW() WHERE LOWER(TRIM(email)) = LOWER(TRIM(?))",
          [cleanEmail]
        );
      } catch (err: any) {
        console.error("[DB UserRepository] Error updateLastLogin in MySQL:", err);
      }
    }
  }
}

