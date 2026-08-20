import { AuditEntry, IAuditRepository } from "./IAuditRepository";
import { DatabaseManager } from "../DatabaseManager";

export class AuditRepository implements IAuditRepository {
  private getAdapter() {
    return DatabaseManager.getInstance().getAdapter();
  }

  async recordLog(entry: AuditEntry): Promise<void> {
    const adapter = this.getAdapter();
    if (!adapter || !adapter.isConnected()) return;

    const id = entry.id || `audit-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`;
    const detailsStr = typeof entry.details === "object" ? JSON.stringify(entry.details) : (entry.details || null);
    const createdAt = entry.createdAt || new Date().toISOString();

    try {
      await adapter.execute(`
        INSERT INTO audit_logs (id, user_id, user_role, action, resource, resource_id, ip, user_agent, status, details, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `, [
        id, entry.userId || "anonymous", entry.userRole || "guest", entry.action,
        entry.resource || null, entry.resourceId || null, entry.ip || null,
        entry.userAgent || null, entry.status, detailsStr, createdAt
      ]);
    } catch (err: any) {
      console.error("[AuditRepository] Error recording audit log:", err.message);
    }
  }

  async getLogs(limit = 100): Promise<AuditEntry[]> {
    const adapter = this.getAdapter();
    if (!adapter || !adapter.isConnected()) return [];

    try {
      const rows = await adapter.query<any>(`SELECT * FROM audit_logs ORDER BY created_at DESC LIMIT ?`, [limit]);
      return rows.map(r => ({
        id: r.id,
        userId: r.user_id,
        userRole: r.user_role,
        action: r.action,
        resource: r.resource,
        resourceId: r.resource_id,
        ip: r.ip,
        userAgent: r.user_agent,
        status: r.status,
        details: r.details ? (r.details.startsWith("{") || r.details.startsWith("[") ? JSON.parse(r.details) : r.details) : null,
        createdAt: r.created_at
      }));
    } catch (err: any) {
      console.error("[AuditRepository] Error fetching audit logs:", err.message);
      return [];
    }
  }
}
