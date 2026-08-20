import { IBranchRepository } from "./IBranchRepository";
import { BranchLog } from "../../../src/types";
import { DatabaseManager } from "../DatabaseManager";

export class BranchRepository implements IBranchRepository {
  private getAdapter() {
    return DatabaseManager.getInstance().getAdapter();
  }

  async getLogs(): Promise<BranchLog[]> {
    const adapter = this.getAdapter();
    if (!adapter || !adapter.isConnected()) return [];

    try {
      const rows = await adapter.query<any>(`
        SELECT b.id, b.branch_name, b.task_id, b.created_at, t.title AS task_title, t.github_pr_number, u.name AS user_name
        FROM branches b
        LEFT JOIN tasks t ON b.task_id = t.id
        LEFT JOIN users u ON b.user_id = u.id
        ORDER BY b.id DESC LIMIT 100
      `);

      return rows.map(b => ({
        id: `log-${b.id}`,
        taskId: b.task_id || "",
        taskTitle: b.task_title || "Acción del Sistema",
        branchName: b.branch_name,
        createdByName: b.user_name || "Sistema",
        createdAt: b.created_at ? new Date(b.created_at).toISOString() : new Date().toISOString(),
        status: b.github_pr_number ? "pr_created" : "created"
      }));
    } catch (err: any) {
      console.error("[BranchRepository] Error fetching branch logs:", err.message);
      return [];
    }
  }

  async logBranch(branchName: string, userId: string, taskId?: string, repoName = "main-repository"): Promise<void> {
    const adapter = this.getAdapter();
    if (!adapter || !adapter.isConnected()) return;

    try {
      await adapter.execute(`
        INSERT INTO branches (branch_name, user_id, task_id, repo_name, created_at)
        VALUES (?, ?, ?, ?, ?)
      `, [branchName, userId, taskId || null, repoName, new Date().toISOString()]);
    } catch (err: any) {
      console.error("[BranchRepository] Error logging branch:", err.message);
    }
  }
}
