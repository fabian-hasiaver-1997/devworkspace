export interface AuditEntry {
  id?: string;
  userId?: string;
  userRole?: string;
  action: string;
  resource?: string;
  resourceId?: string;
  ip?: string;
  userAgent?: string;
  status: "SUCCESS" | "DENIED" | "FAILED";
  details?: any;
  createdAt?: string;
}

export interface IAuditRepository {
  recordLog(entry: AuditEntry): Promise<void>;
  getLogs(limit?: number): Promise<AuditEntry[]>;
}
