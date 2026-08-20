import { Request, Response, NextFunction } from "express";
import { verifyToken, JwtUserPayload } from "../services/authService";
import { identityService } from "../identity/IdentityService";
import { recordAuditLog } from "../services/securityService";

export interface AuthenticatedUser {
  userId: string;
  role: "project_leader" | "developer" | "leader" | "worker";
  email: string;
  fullName?: string;
  isApproved?: boolean;
}

export interface AuthenticatedRequest extends Request {
  user?: AuthenticatedUser;
}

/**
 * JWT Authentication Middleware
 * Extracts JWT token from Authorization header or query parameter, verifies signature,
 * and attaches authenticated user identity to req.user.
 */
export async function authenticateToken(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  let token: string | undefined;

  const authHeader = req.headers["authorization"] || req.headers["Authorization"];
  if (typeof authHeader === "string" && authHeader.startsWith("Bearer ")) {
    token = authHeader.substring(7).trim();
  } else if (typeof req.headers["x-auth-token"] === "string") {
    token = req.headers["x-auth-token"].trim();
  } else if (typeof req.query.token === "string") {
    token = req.query.token.trim();
  }

  if (!token) {
    recordAuditLog({
      userId: "anonymous",
      userRole: "system",
      action: "AUTH_CHECK",
      resource: req.path,
      status: "DENIED",
      details: { reason: "Missing Authorization token", path: req.path }
    });
    return res.status(401).json({ error: "Acceso denegado. Token de autenticación JWT requerido." });
  }

  const payload = verifyToken(token);
  if (!payload || !payload.userId) {
    recordAuditLog({
      userId: "unknown",
      userRole: "system",
      action: "AUTH_CHECK",
      resource: req.path,
      status: "DENIED",
      details: { reason: "Invalid or expired JWT token", path: req.path }
    });
    return res.status(401).json({ error: "Sesión inválida o token JWT expirado. Por favor inicia sesión nuevamente." });
  }

  // Look up user from Identity Layer to get current status and verified details
  let identityUser = await identityService.findById(payload.userId);
  if (!identityUser && payload.email) {
    identityUser = await identityService.findByEmail(payload.email);
  }

  const isLeader = identityUser
    ? identityUser.role === "PROJECT_LEADER"
    : (payload.role === "project_leader" || payload.role === "leader");

  const role = isLeader ? "project_leader" : "developer";
  const isApproved = identityUser && identityUser.isApproved !== undefined ? identityUser.isApproved : true;

  req.user = {
    userId: identityUser ? identityUser.id : payload.userId,
    role,
    email: identityUser ? identityUser.email : payload.email,
    fullName: identityUser ? identityUser.name : undefined,
    isApproved
  };

  next();
}

/**
 * Role-Based Access Control (RBAC) Middleware Generator
 */
export function requireRole(...roles: (string | string[])[]) {
  const allowedRoles = roles.flat();
  return (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    if (!req.user) {
      return res.status(401).json({ error: "No autenticado. Inicia sesión primero." });
    }

    const userRole = req.user.role;
    const isLeader = userRole === "project_leader" || userRole === "leader";
    const isWorker = userRole === "developer" || userRole === "worker";

    // Standardize role matching
    const roleMatches = allowedRoles.some(role => {
      if (role === "project_leader" || role === "leader") return isLeader;
      if (role === "developer" || role === "worker") return isWorker;
      return role === userRole;
    });

    if (!roleMatches) {
      recordAuditLog({
        userId: req.user.userId,
        userRole: isLeader ? "leader" : "worker",
        action: "RBAC_CHECK",
        resource: req.path,
        status: "DENIED",
        details: { requiredRoles: allowedRoles, actualRole: userRole, path: req.path }
      });
      return res.status(403).json({ error: `Acceso restringido. Se requiere rol de: ${allowedRoles.join(" o ")}` });
    }

    // Unapproved developers cannot access protected endpoints
    if (isWorker && req.user.isApproved === false) {
      recordAuditLog({
        userId: req.user.userId,
        userRole: "worker",
        action: "APPROVAL_CHECK",
        resource: req.path,
        status: "DENIED",
        details: { reason: "Account unapproved", path: req.path }
      });
      return res.status(403).json({ error: "Tu cuenta está pendiente de autorización por el Project Leader." });
    }

    next();
  };
}

export function requireApproved(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  if (req.user && (req.user.role === "developer" || req.user.role === "worker") && req.user.isApproved === false) {
    return res.status(403).json({ error: "Tu cuenta está pendiente de autorización por el Project Leader." });
  }
  next();
}

export const requireLeader = requireRole("project_leader", "leader");
export const requireDeveloperOrLeader = requireRole("developer", "worker", "project_leader", "leader");
