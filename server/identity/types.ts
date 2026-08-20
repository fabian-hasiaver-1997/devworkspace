export type UserRole = "PROJECT_LEADER" | "DEVELOPER" | "project_leader" | "developer";
export type UserStatus = "active" | "pending" | "suspended" | "available";

export interface User {
  id: string;
  name: string;
  email: string;
  passwordHash?: string;
  role: "PROJECT_LEADER" | "DEVELOPER";
  status: UserStatus;
  isApproved: boolean;
  avatarUrl?: string;
  specialty?: string;
  favoriteIde?: string;
  createdAt: string;
  updatedAt: string;
}

export function normalizeRole(role?: string): "PROJECT_LEADER" | "DEVELOPER" {
  if (!role) return "DEVELOPER";
  const r = role.toLowerCase().trim();
  if (r === "project_leader" || r === "leader" || r === "project-leader") {
    return "PROJECT_LEADER";
  }
  return "DEVELOPER";
}
