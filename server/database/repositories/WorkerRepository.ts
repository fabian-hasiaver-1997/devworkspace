import { IWorkerRepository } from "./IWorkerRepository";
import { WorkerProfile } from "../../../src/types";
import { DatabaseManager } from "../DatabaseManager";

export class WorkerRepository implements IWorkerRepository {
  private getAdapter() {
    return DatabaseManager.getInstance().getAdapter();
  }

  async getWorkers(): Promise<WorkerProfile[]> {
    const adapter = this.getAdapter();
    if (!adapter || !adapter.isConnected()) return [];

    try {
      const rows = await adapter.query<any>("SELECT * FROM users WHERE role = 'developer' OR role = 'worker'");
      const workers: WorkerProfile[] = [];

      for (const u of rows) {
        const intRows = await adapter.query<any>("SELECT platform, username FROM integrations WHERE user_id = ?", [u.id]);
        const w: WorkerProfile & { trelloUsername?: string } = {
          id: u.id,
          name: u.name,
          avatarUrl: u.avatar_url || "",
          email: u.email || "",
          isApproved: u.is_approved === 1 || u.is_approved === true,
          specialty: u.specialty || "Fullstack",
          status: u.status || "available",
          favoriteIde: u.favorite_ide || "vscode"
        };

        for (const int of intRows) {
          if (int.platform === "github") w.githubUsername = int.username;
          else if (int.platform === "gitlab") w.gitlabUsername = int.username;
          else if (int.platform === "slack") w.slackUsername = int.username;
          else if (int.platform === "trello") w.trelloUsername = int.username;
        }

        workers.push(w);
      }

      return workers;
    } catch (err: any) {
      console.error("[WorkerRepository] Error fetching workers:", err.message);
      return [];
    }
  }

  async saveWorker(w: WorkerProfile): Promise<WorkerProfile> {
    const adapter = this.getAdapter();
    if (!adapter || !adapter.isConnected()) return w;

    const engine = adapter.getEngineType();
    const isAppr = w.isApproved ? 1 : 0;
    const emailVal = w.email || `${w.id}@devworkspace.local`;

    if (engine === "sqlite") {
      await adapter.execute(`
        INSERT INTO users (id, name, email, role, avatar_url, is_approved, specialty, status, favorite_ide)
        VALUES (?, ?, ?, 'developer', ?, ?, ?, ?, ?)
        ON CONFLICT(id) DO UPDATE SET
          name = excluded.name, email = excluded.email, avatar_url = excluded.avatar_url,
          is_approved = excluded.is_approved, specialty = excluded.specialty,
          status = excluded.status, favorite_ide = excluded.favorite_ide
      `, [w.id, w.name, emailVal, w.avatarUrl || null, isAppr, w.specialty || "Fullstack", w.status || "available", w.favoriteIde || "vscode"]);
    } else if (engine === "postgres") {
      await adapter.execute(`
        INSERT INTO users (id, name, email, role, avatar_url, is_approved, specialty, status, favorite_ide)
        VALUES (?, ?, ?, 'developer', ?, ?, ?, ?, ?)
        ON CONFLICT(id) DO UPDATE SET
          name = EXCLUDED.name, email = EXCLUDED.email, avatar_url = EXCLUDED.avatar_url,
          is_approved = EXCLUDED.is_approved, specialty = EXCLUDED.specialty,
          status = EXCLUDED.status, favorite_ide = EXCLUDED.favorite_ide
      `, [w.id, w.name, emailVal, w.avatarUrl || null, w.isApproved ? true : false, w.specialty || "Fullstack", w.status || "available", w.favoriteIde || "vscode"]);
    } else {
      await adapter.execute(`
        INSERT INTO users (id, name, email, role, avatar_url, is_approved, specialty, status, favorite_ide)
        VALUES (?, ?, ?, 'developer', ?, ?, ?, ?, ?)
        ON DUPLICATE KEY UPDATE
          name = VALUES(name), email = VALUES(email), avatar_url = VALUES(avatar_url),
          is_approved = VALUES(is_approved), specialty = VALUES(specialty),
          status = VALUES(status), favorite_ide = VALUES(favorite_ide)
      `, [w.id, w.name, emailVal, w.avatarUrl || null, isAppr, w.specialty || "Fullstack", w.status || "available", w.favoriteIde || "vscode"]);
    }

    // Sync integrations
    await adapter.execute("DELETE FROM integrations WHERE user_id = ?", [w.id]);
    if (w.githubUsername) {
      await adapter.execute("INSERT INTO integrations (user_id, platform, username) VALUES (?, 'github', ?)", [w.id, w.githubUsername]);
    }
    if (w.gitlabUsername) {
      await adapter.execute("INSERT INTO integrations (user_id, platform, username) VALUES (?, 'gitlab', ?)", [w.id, w.gitlabUsername]);
    }
    if (w.slackUsername) {
      await adapter.execute("INSERT INTO integrations (user_id, platform, username) VALUES (?, 'slack', ?)", [w.id, w.slackUsername]);
    }

    return w;
  }

  async approveWorker(workerId: string, isApproved: boolean): Promise<boolean> {
    const adapter = this.getAdapter();
    if (!adapter || !adapter.isConnected()) return false;

    const apprVal = isApproved ? (adapter.getEngineType() === "postgres" ? true : 1) : (adapter.getEngineType() === "postgres" ? false : 0);
    const res = await adapter.execute("UPDATE users SET is_approved = ? WHERE id = ?", [apprVal, workerId]);
    return res.affectedRows > 0;
  }
}
