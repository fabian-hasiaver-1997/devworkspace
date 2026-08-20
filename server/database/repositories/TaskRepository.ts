import { ITaskRepository } from "./ITaskRepository";
import { Task } from "../../../src/types";
import { DatabaseManager } from "../DatabaseManager";

export class TaskRepository implements ITaskRepository {
  private getAdapter() {
    return DatabaseManager.getInstance().getAdapter();
  }

  async getAllTasks(): Promise<Task[]> {
    const adapter = this.getAdapter();
    if (!adapter || !adapter.isConnected()) return [];

    try {
      const rows = await adapter.query<any>("SELECT * FROM tasks");
      return rows.map(t => ({
        id: t.id,
        title: t.title,
        description: t.description || "",
        listId: t.list_id,
        listName: t.list_name,
        assigneeId: t.assignee_id || null,
        branchName: t.branch_name || null,
        githubPrNumber: t.github_pr_number || null,
        githubPrUrl: t.github_pr_url || null,
        trelloUrl: t.trello_url || undefined,
        updatedAt: t.updated_at || new Date().toISOString(),
        workerCompleted: t.worker_completed === 1 || t.worker_completed === true
      }));
    } catch (err: any) {
      console.error("[TaskRepository] Error fetching tasks:", err.message);
      return [];
    }
  }

  async getTaskById(id: string): Promise<Task | null> {
    const adapter = this.getAdapter();
    if (!adapter || !adapter.isConnected()) return null;

    try {
      const rows = await adapter.query<any>("SELECT * FROM tasks WHERE id = ?", [id]);
      if (rows.length === 0) return null;
      const t = rows[0];
      return {
        id: t.id,
        title: t.title,
        description: t.description || "",
        listId: t.list_id,
        listName: t.list_name,
        assigneeId: t.assignee_id || null,
        branchName: t.branch_name || null,
        githubPrNumber: t.github_pr_number || null,
        githubPrUrl: t.github_pr_url || null,
        trelloUrl: t.trello_url || undefined,
        updatedAt: t.updated_at || new Date().toISOString(),
        workerCompleted: t.worker_completed === 1 || t.worker_completed === true
      };
    } catch (err: any) {
      console.error("[TaskRepository] Error fetching task by id:", err.message);
      return null;
    }
  }

  async saveTasks(tasks: Task[]): Promise<void> {
    const adapter = this.getAdapter();
    if (!adapter || !adapter.isConnected()) return;

    for (const t of tasks) {
      await this.updateTask(t);
    }
  }

  async updateTask(t: Task): Promise<void> {
    const adapter = this.getAdapter();
    if (!adapter || !adapter.isConnected()) return;

    const engine = adapter.getEngineType();
    const isCompleted = t.workerCompleted ? 1 : 0;

    if (engine === "sqlite") {
      await adapter.execute(`
        INSERT INTO tasks (id, title, description, list_id, list_name, assignee_id, branch_name, github_pr_number, github_pr_url, worker_completed, trello_url, updated_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(id) DO UPDATE SET
          title = excluded.title,
          description = excluded.description,
          list_id = excluded.list_id,
          list_name = excluded.list_name,
          assignee_id = excluded.assignee_id,
          branch_name = excluded.branch_name,
          github_pr_number = excluded.github_pr_number,
          github_pr_url = excluded.github_pr_url,
          worker_completed = excluded.worker_completed,
          trello_url = excluded.trello_url,
          updated_at = excluded.updated_at
      `, [
        t.id, t.title, t.description || null, t.listId, t.listName, t.assigneeId || null,
        t.branchName || null, t.githubPrNumber || null, t.githubPrUrl || null,
        isCompleted, t.trelloUrl || null, t.updatedAt || new Date().toISOString()
      ]);
    } else if (engine === "postgres") {
      await adapter.execute(`
        INSERT INTO tasks (id, title, description, list_id, list_name, assignee_id, branch_name, github_pr_number, github_pr_url, worker_completed, trello_url, updated_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(id) DO UPDATE SET
          title = EXCLUDED.title,
          description = EXCLUDED.description,
          list_id = EXCLUDED.list_id,
          list_name = EXCLUDED.list_name,
          assignee_id = EXCLUDED.assignee_id,
          branch_name = EXCLUDED.branch_name,
          github_pr_number = EXCLUDED.github_pr_number,
          github_pr_url = EXCLUDED.github_pr_url,
          worker_completed = EXCLUDED.worker_completed,
          trello_url = EXCLUDED.trello_url,
          updated_at = EXCLUDED.updated_at
      `, [
        t.id, t.title, t.description || null, t.listId, t.listName, t.assigneeId || null,
        t.branchName || null, t.githubPrNumber || null, t.githubPrUrl || null,
        t.workerCompleted ? true : false, t.trelloUrl || null, t.updatedAt || new Date().toISOString()
      ]);
    } else {
      await adapter.execute(`
        INSERT INTO tasks (id, title, description, list_id, list_name, assignee_id, branch_name, github_pr_number, github_pr_url, worker_completed, trello_url, updated_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ON DUPLICATE KEY UPDATE
          title = VALUES(title),
          description = VALUES(description),
          list_id = VALUES(list_id),
          list_name = VALUES(list_name),
          assignee_id = VALUES(assignee_id),
          branch_name = VALUES(branch_name),
          github_pr_number = VALUES(github_pr_number),
          github_pr_url = VALUES(github_pr_url),
          worker_completed = VALUES(worker_completed),
          trello_url = VALUES(trello_url),
          updated_at = VALUES(updated_at)
      `, [
        t.id, t.title, t.description || null, t.listId, t.listName, t.assigneeId || null,
        t.branchName || null, t.githubPrNumber || null, t.githubPrUrl || null,
        isCompleted, t.trelloUrl || null, t.updatedAt || new Date().toISOString()
      ]);
    }
  }

  async assignTask(taskId: string, workerId: string): Promise<Task | null> {
    const task = await this.getTaskById(taskId);
    if (!task) return null;
    task.assigneeId = workerId;
    task.updatedAt = new Date().toISOString();
    await this.updateTask(task);
    return task;
  }
}
