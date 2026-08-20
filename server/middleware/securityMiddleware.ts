import { Request, Response, NextFunction } from "express";
import path from "path";
import { recordAuditLog } from "../services/securityService";

/**
 * Enterprise Security Headers Middleware
 * Protects against MIME-sniffing, Clickjacking, XSS, and Information Leakage.
 */
export function securityHeaders(req: Request, res: Response, next: NextFunction) {
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("X-Frame-Options", "SAMEORIGIN");
  res.setHeader("X-XSS-Protection", "1; mode=block");
  res.setHeader("Strict-Transport-Security", "max-age=31536000; includeSubDomains");
  res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
  next();
}

/**
 * Sliding Window In-Memory Rate Limiter
 */
interface RateLimitRecord {
  count: number;
  resetTime: number;
}

const rateLimitStore = new Map<string, RateLimitRecord>();

export function rateLimiter(windowMs: number = 60000, maxRequests: number = 30, keyPrefix: string = "rl") {
  return (req: Request, res: Response, next: NextFunction) => {
    const ip = req.ip || req.socket.remoteAddress || "127.0.0.1";
    const key = `${keyPrefix}:${ip}`;
    const now = Date.now();

    const record = rateLimitStore.get(key);

    if (!record || now > record.resetTime) {
      rateLimitStore.set(key, {
        count: 1,
        resetTime: now + windowMs
      });
      return next();
    }

    if (record.count >= maxRequests) {
      recordAuditLog({
        userId: ip,
        userRole: "system",
        action: "RATE_LIMIT_EXCEEDED",
        resource: req.path,
        status: "DENIED",
        details: { ip, path: req.path, count: record.count }
      });
      return res.status(429).json({
        error: "Demasiadas peticiones desde esta dirección IP. Por favor espera un minuto e intenta de nuevo."
      });
    }

    record.count += 1;
    next();
  };
}

export const authRateLimiter = rateLimiter(60000, 15, "auth"); // Max 15 auth requests per minute
export const terminalRateLimiter = rateLimiter(60000, 30, "term"); // Max 30 terminal commands per minute

/**
 * Path Traversal Prevention Helper
 * Verifies that targetPath resolves strictly within baseDir.
 */
export function isPathSafe(baseDir: string, targetPath: string): boolean {
  if (!targetPath || typeof targetPath !== "string") return false;
  
  // Reject explicit path traversal sequences
  if (targetPath.includes("..") || targetPath.includes("\0")) {
    return false;
  }

  const resolvedBase = path.resolve(baseDir);
  const resolvedTarget = path.resolve(baseDir, targetPath);

  return resolvedTarget.startsWith(resolvedBase);
}

/**
 * Command Execution Restrictions & Shell Injection Guard
 * Restricts dangerous system operations, reverse shells, and disk wipe attempts.
 */
const BANNED_PATTERNS = [
  /rm\s+(-[rRfs]+|--recursive|--force)\s+[\/\~]/i, // rm -rf / or ~
  /mkfs/i,
  /dd\s+if=/i,
  /shutdown/i,
  /reboot/i,
  /init\s+[06]/i,
  /:()\s*\{\s*:\s*\|\s*:\s*&\s*\}\s*;/i, // fork bomb
  /curl\s+.*\|\s*(bash|sh)/i, // pipe curl to shell
  /wget\s+.*\|\s*(bash|sh)/i, // pipe wget to shell
  /nc\s+-[eE]/i, // netcat reverse shell
  /bash\s+-i/i, // interactive reverse shell
  /chmod\s+-R\s+777\s+[\/]/i,
  />\s*\/dev\/sd[a-z]/i,
  />\s*\/dev\/null\s+2>&1\s+&/i
];

export function validateCommand(command: string): { safe: boolean; reason?: string } {
  if (!command || typeof command !== "string") {
    return { safe: false, reason: "Comando vacío o no válido" };
  }

  const trimmed = command.trim();
  if (trimmed.length > 500) {
    return { safe: false, reason: "El comando excede la longitud máxima permitida (500 caracteres)" };
  }

  for (const pattern of BANNED_PATTERNS) {
    if (pattern.test(trimmed)) {
      return {
        safe: false,
        reason: "Comando bloqueado por políticas de seguridad del servidor (Operación riesgosa detectada)"
      };
    }
  }

  return { safe: true };
}

/**
 * Express Middleware: Prevent Path Traversal in Terminal/Workspace Endpoints
 */
export function preventPathTraversal(req: Request, res: Response, next: NextFunction) {
  const { taskId, files } = req.body;
  if (taskId && typeof taskId === "string" && (taskId.includes("..") || taskId.includes("\0"))) {
    return res.status(400).json({ error: "Identificador de tarea inválido (intento de path traversal detectado)." });
  }

  if (Array.isArray(files)) {
    for (const f of files) {
      if (f.path && !isPathSafe(process.cwd(), f.path)) {
        return res.status(400).json({ error: `Ruta de archivo no permitida (${f.path}). Intento de path traversal detectado.` });
      }
    }
  }

  next();
}

/**
 * Express Middleware: Terminal Command Validation
 */
export function validateTerminalCommand(req: Request, res: Response, next: NextFunction) {
  const { command } = req.body;
  if (!command) {
    return res.status(400).json({ error: "Comando es requerido." });
  }

  const result = validateCommand(command);
  if (!result.safe) {
    recordAuditLog({
      userId: req.ip || "unknown",
      userRole: "system",
      action: "COMMAND_BLOCKED",
      resource: "/api/terminal/run",
      status: "DENIED",
      details: { command, reason: result.reason }
    });
    return res.status(400).json({ error: result.reason || "Comando no permitido por políticas de seguridad." });
  }

  next();
}
