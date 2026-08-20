import bcrypt from "bcrypt";
import jwt from "jsonwebtoken";
import { identityService } from "./IdentityService";
import { User, normalizeRole } from "./types";
import { config } from "../config";

export interface AuthResult {
  success: boolean;
  user?: User;
  token?: string;
  error?: string;
  lockedUntil?: Date;
}

const failedAttemptsMap = new Map<string, { attempts: number; lockedUntil?: Date }>();

export class AuthenticationService {
  private static instance: AuthenticationService | null = null;
  private jwtSecret = config.jwtSecret || process.env.JWT_SECRET || "devworkspace-jwt-secret-key-2025";

  public static getInstance(): AuthenticationService {
    if (!AuthenticationService.instance) {
      AuthenticationService.instance = new AuthenticationService();
    }
    return AuthenticationService.instance;
  }

  public async hashPassword(password: string): Promise<string> {
    const salt = await bcrypt.genSalt(10);
    return bcrypt.hash(password, salt);
  }

  public async comparePassword(plain: string, hash: string): Promise<boolean> {
    if (!plain || !hash) return false;
    return bcrypt.compare(plain, hash);
  }

  public generateToken(userId: string, role: string, email?: string): string {
    const payload = {
      userId,
      role: normalizeRole(role) === "PROJECT_LEADER" ? "project_leader" : "developer",
      canonicalRole: normalizeRole(role),
      email: email || ""
    };
    return jwt.sign(payload, this.jwtSecret, { expiresIn: "7d" });
  }

  public verifyToken(token: string): { userId: string; role: string; canonicalRole: string; email?: string } | null {
    try {
      const decoded = jwt.verify(token, this.jwtSecret) as any;
      if (decoded && decoded.userId) {
        return {
          userId: decoded.userId,
          role: decoded.role || (decoded.canonicalRole === "PROJECT_LEADER" ? "project_leader" : "developer"),
          canonicalRole: decoded.canonicalRole || (decoded.role === "project_leader" || decoded.role === "leader" ? "PROJECT_LEADER" : "DEVELOPER"),
          email: decoded.email
        };
      }
      return null;
    } catch (e) {
      return null;
    }
  }

  public async authenticate(email: string, plainPassword: string): Promise<AuthResult> {
    const cleanEmail = email.toLowerCase().trim();
    const tracker = failedAttemptsMap.get(cleanEmail);

    if (tracker?.lockedUntil && tracker.lockedUntil > new Date()) {
      const remainingMinutes = Math.ceil((tracker.lockedUntil.getTime() - Date.now()) / 60000);
      return {
        success: false,
        error: `Cuenta temporalmente bloqueada por múltiples intentos fallidos. Intente nuevamente en ${remainingMinutes} minutos.`,
        lockedUntil: tracker.lockedUntil
      };
    }

    const user = await identityService.findByEmail(cleanEmail);
    if (!user) {
      this.recordFailedAttempt(cleanEmail);
      return { success: false, error: "Credenciales de acceso inválidas." };
    }

    if (user.status === "suspended") {
      return { success: false, error: "Esta cuenta ha sido suspendida. Contacte al Project Leader." };
    }

    if (!user.isApproved && user.role === "DEVELOPER") {
      return { success: false, error: "Su cuenta está pendiente de aprobación por el Project Leader." };
    }

    if (!user.passwordHash) {
      return { success: false, error: "El usuario no tiene contraseña configurada." };
    }

    const isValid = await this.comparePassword(plainPassword, user.passwordHash);
    if (!isValid) {
      const lockInfo = this.recordFailedAttempt(cleanEmail);
      if (lockInfo?.lockedUntil) {
        return {
          success: false,
          error: "Demasiados intentos fallidos. Cuenta bloqueada temporalmente por 15 minutos.",
          lockedUntil: lockInfo.lockedUntil
        };
      }
      return { success: false, error: "Credenciales de acceso inválidas." };
    }

    // Reset failed attempts on success
    failedAttemptsMap.delete(cleanEmail);

    // Update last login
    await identityService.updateLastLogin(cleanEmail);

    const token = this.generateToken(user.id, user.role, user.email);

    return {
      success: true,
      user,
      token
    };
  }

  private recordFailedAttempt(email: string): { attempts: number; lockedUntil?: Date } {
    const entry = failedAttemptsMap.get(email) || { attempts: 0 };
    entry.attempts += 1;

    if (entry.attempts >= 5) {
      entry.lockedUntil = new Date(Date.now() + 15 * 60 * 1000); // 15 mins lock
    }

    failedAttemptsMap.set(email, entry);
    return entry;
  }
}

export const authenticationService = AuthenticationService.getInstance();
