import crypto from "crypto";

// AES-256-GCM encryption key derived or fallback from env
const ENCRYPTION_KEY = process.env.ENCRYPTION_KEY 
  ? crypto.scryptSync(process.env.ENCRYPTION_KEY, 'devworkspace_salt_2026', 32)
  : crypto.scryptSync('devworkspace_default_master_encryption_key_2026', 'devworkspace_salt_2026', 32);

const ALGORITHM = 'aes-256-gcm';

/**
 * Encrypts sensitive string using AES-256-GCM
 */
export function encryptSecret(plainText: string): string {
  if (!plainText) return "";
  const iv = crypto.randomBytes(12); // 96-bit IV for GCM
  const cipher = crypto.createCipheriv(ALGORITHM, ENCRYPTION_KEY, iv);
  
  let encrypted = cipher.update(plainText, 'utf8', 'hex');
  encrypted += cipher.final('hex');
  const authTag = cipher.getAuthTag().toString('hex');
  
  // Format: iv:authTag:encryptedHex
  return `${iv.toString('hex')}:${authTag}:${encrypted}`;
}

/**
 * Decrypts AES-256-GCM encrypted payload
 */
export function decryptSecret(encryptedPayload: string): string {
  if (!encryptedPayload) return "";
  if (!encryptedPayload.includes(':')) return encryptedPayload; // Fallback for unencrypted legacy plain text

  try {
    const parts = encryptedPayload.split(':');
    if (parts.length !== 3) return encryptedPayload;

    const [ivHex, authTagHex, encryptedHex] = parts;
    const iv = Buffer.from(ivHex, 'hex');
    const authTag = Buffer.from(authTagHex, 'hex');
    const decipher = crypto.createDecipheriv(ALGORITHM, ENCRYPTION_KEY, iv);
    
    decipher.setAuthTag(authTag);
    let decrypted = decipher.update(encryptedHex, 'hex', 'utf8');
    decrypted += decipher.final('utf8');
    
    return decrypted;
  } catch (err) {
    console.error("[SECURITY] Failed to decrypt payload, returning fallback", err);
    return encryptedPayload;
  }
}

/**
 * XSS Sanitization for user input strings
 */
export function sanitizeInput(input: string): string {
  if (typeof input !== "string") return input;
  return input
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#x27;")
    .replace(/\//g, "&#x2F;");
}

/**
 * Enterprise Compliance Audit Event Interface (SOC2 / ISO27001)
 */
export interface AuditLogEntry {
  id: string;
  timestamp: string;
  userId: string;
  userRole: "leader" | "worker" | "system";
  action: string;
  resource: string;
  ipAddress?: string;
  userAgent?: string;
  status: "SUCCESS" | "FAILURE" | "DENIED";
  details?: Record<string, any>;
}

const auditLogsStore: AuditLogEntry[] = [];

export function recordAuditLog(entry: Omit<AuditLogEntry, "id" | "timestamp">): AuditLogEntry {
  const fullEntry: AuditLogEntry = {
    id: `audit-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`,
    timestamp: new Date().toISOString(),
    ...entry
  };
  auditLogsStore.unshift(fullEntry);
  if (auditLogsStore.length > 1000) {
    auditLogsStore.pop(); // Keep memory bounded
  }
  console.log(`[AUDIT LOG] [${fullEntry.status}] ${fullEntry.action} by ${fullEntry.userId} on ${fullEntry.resource}`);
  return fullEntry;
}

export function getAuditLogs(limit = 100): AuditLogEntry[] {
  return auditLogsStore.slice(0, limit);
}

/**
 * SaaS Multi-Tenant Commercial Quotas & Plan Limits Engine
 */
export interface TenantPlan {
  planId: "starter" | "pro" | "enterprise";
  maxDevelopers: number;
  maxProjects: number;
  aiMonthlyCredits: number;
  customSsoEnabled: boolean;
  auditLogsRetentionDays: number;
}

export const SAAS_PLANS: Record<string, TenantPlan> = {
  starter: {
    planId: "starter",
    maxDevelopers: 5,
    maxProjects: 2,
    aiMonthlyCredits: 100,
    customSsoEnabled: false,
    auditLogsRetentionDays: 7
  },
  pro: {
    planId: "pro",
    maxDevelopers: 25,
    maxProjects: 10,
    aiMonthlyCredits: 2500,
    customSsoEnabled: true,
    auditLogsRetentionDays: 90
  },
  enterprise: {
    planId: "enterprise",
    maxDevelopers: 1000,
    maxProjects: 100,
    aiMonthlyCredits: 50000,
    customSsoEnabled: true,
    auditLogsRetentionDays: 365
  }
};
