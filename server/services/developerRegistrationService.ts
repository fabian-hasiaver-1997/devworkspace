import fs from "fs";
import path from "path";
import crypto from "crypto";
import { identityService } from "../identity/IdentityService";
import { authenticationService } from "../identity/AuthenticationService";
import { recordAuditLog } from "./securityService";
import { sendDeveloperRegistrationEmail, sendApprovalEmail } from "./emailService";

export type RegistrationMode = "disabled" | "open" | "invitation" | "approval";

export interface DeveloperRegistrationSettings {
  enabled: boolean;
  mode: RegistrationMode;
  updatedAt: string;
}

export interface InvitationToken {
  id: string;
  token: string;
  email: string;
  createdBy: string;
  createdAt: string;
  expiresAt: string;
  used: boolean;
  usedAt?: string;
  usedByUserId?: string;
}

const SETTINGS_FILE = path.join(process.cwd(), "server-registration-settings.json");
const INVITATIONS_FILE = path.join(process.cwd(), "server-invitations.json");

function loadSettings(): DeveloperRegistrationSettings {
  if (fs.existsSync(SETTINGS_FILE)) {
    try {
      return JSON.parse(fs.readFileSync(SETTINGS_FILE, "utf-8"));
    } catch (e) {
      console.error("[DeveloperRegistration] Error reading registration settings file:", e);
    }
  }
  return {
    enabled: false, // Default: DISABLED as per Requirement 15
    mode: "invitation", // Default mode: Solo invitaciones as per Requirement 16
    updatedAt: new Date().toISOString()
  };
}

function saveSettings(settings: DeveloperRegistrationSettings): void {
  try {
    settings.updatedAt = new Date().toISOString();
    fs.writeFileSync(SETTINGS_FILE, JSON.stringify(settings, null, 2), "utf-8");
  } catch (e) {
    console.error("[DeveloperRegistration] Error saving registration settings file:", e);
  }
}

function loadInvitations(): InvitationToken[] {
  if (fs.existsSync(INVITATIONS_FILE)) {
    try {
      return JSON.parse(fs.readFileSync(INVITATIONS_FILE, "utf-8"));
    } catch (e) {
      console.error("[DeveloperRegistration] Error reading invitations file:", e);
    }
  }
  return [];
}

function saveInvitations(invitations: InvitationToken[]): void {
  try {
    fs.writeFileSync(INVITATIONS_FILE, JSON.stringify(invitations, null, 2), "utf-8");
  } catch (e) {
    console.error("[DeveloperRegistration] Error saving invitations file:", e);
  }
}

export class DeveloperRegistrationService {
  private static instance: DeveloperRegistrationService | null = null;

  public static getInstance(): DeveloperRegistrationService {
    if (!DeveloperRegistrationService.instance) {
      DeveloperRegistrationService.instance = new DeveloperRegistrationService();
    }
    return DeveloperRegistrationService.instance;
  }

  public getSettings(): DeveloperRegistrationSettings {
    return loadSettings();
  }

  public updateSettings(enabled: boolean, mode: RegistrationMode, leaderUserId: string): DeveloperRegistrationSettings {
    const settings: DeveloperRegistrationSettings = {
      enabled,
      mode,
      updatedAt: new Date().toISOString()
    };
    saveSettings(settings);

    recordAuditLog({
      userId: leaderUserId,
      userRole: "leader",
      action: "DEVELOPER_REGISTRATION_SETTINGS_UPDATED",
      resource: "developer-registration/settings",
      status: "SUCCESS",
      details: { enabled, mode }
    });

    return settings;
  }

  public createInvitation(email: string, createdByLeaderId: string): { invitation: InvitationToken; inviteUrl: string } {
    const cleanEmail = (email || "").toLowerCase().trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      throw new Error("Formato de correo electrónico para la invitación es inválido.");
    }

    const token = crypto.randomBytes(32).toString("hex");
    const now = new Date();
    const expiresAt = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000); // 7 days expiration

    const invitation: InvitationToken = {
      id: "inv-" + Date.now() + "-" + Math.floor(Math.random() * 1000),
      token,
      email: cleanEmail,
      createdBy: createdByLeaderId,
      createdAt: now.toISOString(),
      expiresAt: expiresAt.toISOString(),
      used: false
    };

    const invitations = loadInvitations();
    invitations.push(invitation);
    saveInvitations(invitations);

    recordAuditLog({
      userId: createdByLeaderId,
      userRole: "leader",
      action: "DEVELOPER_INVITATION_CREATED",
      resource: "invitations/create",
      status: "SUCCESS",
      details: { email: cleanEmail, token }
    });

    const inviteUrl = `/register/developer?token=${token}`;

    return { invitation, inviteUrl };
  }

  public verifyInvitationToken(token: string): { valid: boolean; email?: string; error?: string } {
    if (!token) return { valid: false, error: "Token de invitación no proporcionado." };

    const invitations = loadInvitations();
    const inv = invitations.find(i => i.token === token);

    if (!inv) {
      return { valid: false, error: "Token de invitación inválido o inexistente." };
    }

    if (inv.used) {
      return { valid: false, error: "Este token de invitación ya fue utilizado previamente." };
    }

    if (new Date(inv.expiresAt) < new Date()) {
      return { valid: false, error: "El token de invitación ha expirado." };
    }

    return { valid: true, email: inv.email };
  }

  public async registerDeveloper(params: {
    fullName: string;
    email: string;
    password: string;
    confirmPassword?: string;
    invitationToken?: string;
    specialty?: string;
  }): Promise<{ success: boolean; user?: any; isApproved: boolean; token?: string; message: string }> {
    const settings = this.getSettings();

    // Requirement 15: Developer registration disabled check
    if (!settings.enabled) {
      recordAuditLog({
        userId: params.email || "anonymous",
        userRole: "system",
        action: "DEVELOPER_REGISTER_ATTEMPT",
        resource: "auth/register-developer",
        status: "DENIED",
        details: { reason: "Developer registration is currently disabled." }
      });
      throw new Error("El registro de Developers está deshabilitado por el Project Leader.");
    }

    if (settings.mode === "disabled") {
      throw new Error("El registro de Developers está configurado como deshabilitado.");
    }

    const { fullName, email, password, confirmPassword, invitationToken, specialty } = params;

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

    // Password Policy
    if (
      password.length < 8 ||
      password.length > 64 ||
      !/[A-Z]/.test(password) ||
      !/[a-z]/.test(password) ||
      !/[0-9]/.test(password) ||
      !/[^A-Za-z0-9]/.test(password) ||
      /\s/.test(password)
    ) {
      throw new Error("Contraseña inválida. Debe incluir al menos 8 caracteres, mayúscula, minúscula, número y símbolo sin espacios.");
    }

    // Check duplicate
    if (await identityService.emailExists(cleanEmail)) {
      throw new Error("Ya existe una cuenta registrada con este correo electrónico.");
    }

    let isApproved = false;
    let validatedInvitation: InvitationToken | null = null;

    // Handle Registration Modes
    if (settings.mode === "invitation") {
      if (!invitationToken) {
        throw new Error("Se requiere un enlace o token de invitación válido para registrarse.");
      }
      const verifyResult = this.verifyInvitationToken(invitationToken);
      if (!verifyResult.valid) {
        throw new Error(verifyResult.error || "Token de invitación inválido.");
      }
      
      const invitations = loadInvitations();
      const invIndex = invitations.findIndex(i => i.token === invitationToken);
      if (invIndex !== -1) {
        validatedInvitation = invitations[invIndex];
      }
      isApproved = true; // Invited developers are pre-approved
    } else if (settings.mode === "open") {
      isApproved = true;
    } else if (settings.mode === "approval") {
      isApproved = false; // Requires manual Project Leader approval
    }

    const passwordHash = await authenticationService.hashPassword(password);
    const userId = "dev-" + Date.now();

    // SERVER STRICTLY SETS ROLE TO "DEVELOPER"
    const user = await identityService.createUser({
      id: userId,
      name: fullName.trim(),
      email: cleanEmail,
      passwordHash,
      role: "DEVELOPER",
      isApproved,
      specialty: specialty || "Fullstack"
    });

    // Mark invitation token as used if applicable
    if (validatedInvitation) {
      const invitations = loadInvitations();
      const idx = invitations.findIndex(i => i.id === validatedInvitation!.id);
      if (idx !== -1) {
        invitations[idx].used = true;
        invitations[idx].usedAt = new Date().toISOString();
        invitations[idx].usedByUserId = user.id;
        saveInvitations(invitations);
      }
    }

    let jwtToken: string | undefined;
    if (isApproved) {
      jwtToken = authenticationService.generateToken(user.id, "developer", cleanEmail);
      sendDeveloperRegistrationEmail(cleanEmail, fullName.trim()).catch(e => console.error(e));
    }

    recordAuditLog({
      userId: user.id,
      userRole: "worker",
      action: "DEVELOPER_REGISTERED",
      resource: "auth/register-developer",
      status: "SUCCESS",
      details: { email: cleanEmail, isApproved, mode: settings.mode }
    });

    return {
      success: true,
      user: {
        id: user.id,
        fullName: user.name,
        email: cleanEmail,
        role: "developer",
        isApproved
      },
      isApproved,
      token: jwtToken,
      message: isApproved
        ? "Cuenta de Developer registrada y activada correctamente."
        : "Cuenta registrada con éxito. Tu cuenta está en estado PENDIENTE de aprobación por el Project Leader."
    };
  }

  public async getPendingDevelopers(): Promise<any[]> {
    try {
      const users = await identityService.findAll();
      return users
        .filter(u => u.role === "DEVELOPER" && u.isApproved === false)
        .map(u => ({
          id: u.id,
          fullName: u.name,
          email: u.email,
          role: "developer",
          isApproved: u.isApproved,
          createdAt: u.createdAt,
          specialty: u.specialty
        }));
    } catch (e) {
      return [];
    }
  }

  public async getInvitations(): Promise<InvitationToken[]> {
    return loadInvitations();
  }

  public async approveDeveloper(userId: string, approved: boolean, leaderUserId: string): Promise<{ success: boolean; message: string }> {
    const user = await identityService.findById(userId);
    if (!user) {
      throw new Error("Developer no encontrado.");
    }

    await identityService.updateUser(userId, { isApproved: approved });

    if (approved && user.email) {
      sendApprovalEmail(user.email, user.name || "Developer").catch(e => console.error(e));
    }

    recordAuditLog({
      userId: leaderUserId,
      userRole: "leader",
      action: approved ? "DEVELOPER_APPROVED" : "DEVELOPER_REJECTED",
      resource: "developers/approve",
      status: "SUCCESS",
      details: { targetUserId: userId, approved, email: user.email }
    });

    return {
      success: true,
      message: approved
        ? `Cuenta de Developer (${user.email}) aprobada con éxito.`
        : `Registro de Developer (${user.email}) rechazado.`
    };
  }
}

export const developerRegistrationService = DeveloperRegistrationService.getInstance();
