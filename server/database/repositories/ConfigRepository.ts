import { IConfigRepository } from "./IConfigRepository";
import { AppConfig } from "../../../src/types";
import { DatabaseManager } from "../DatabaseManager";

export class ConfigRepository implements IConfigRepository {
  private getAdapter() {
    return DatabaseManager.getInstance().getAdapter();
  }

  async getConfig(): Promise<AppConfig | null> {
    const adapter = this.getAdapter();
    if (!adapter || !adapter.isConnected()) return null;

    try {
      const rows = await adapter.query<any>("SELECT * FROM app_config WHERE id = 1");
      if (rows.length === 0) return null;
      const c = rows[0];
      return {
        githubToken: c.github_token || "",
        githubOwner: c.github_owner || "",
        githubRepo: c.github_repo || "",
        gitProvider: c.git_provider || "github",
        gitlabToken: c.gitlab_token || "",
        gitlabOwner: c.gitlab_owner || "",
        gitlabRepo: c.gitlab_repo || "",
        trelloKey: c.trello_key || "",
        trelloToken: c.trello_token || "",
        trelloBoardId: c.trello_board_id || "",
        trelloToDoListId: c.trello_to_do_list_id || "list-todo",
        trelloInProgressListId: c.trello_in_progress_list_id || "list-inprogress",
        trelloDoneListId: c.trello_done_list_id || "list-done",
        leaderPassword: c.leader_password || "admin",
        leaderName: c.leader_name || "Líder de Proyecto",
        leaderGithubUsername: c.leader_github_username || "",
        leaderAvatarUrl: c.leader_avatar_url || "",
        leaderEmail: c.leader_email || "",
        passwordLastChanged: c.password_last_changed || "",
        leaderSlackUsername: c.leader_slack_username || "",
        dbProvider: c.db_provider || "sqlite",
        dbHost: c.db_host || "localhost",
        dbPort: c.db_port || "3306",
        dbUser: c.db_user || "root",
        dbPassword: c.db_password || "",
        dbName: c.db_name || "devworkspace",
        smtpPassword: c.smtp_password || ""
      };
    } catch (err: any) {
      console.error("[ConfigRepository] Error fetching config:", err.message);
      return null;
    }
  }

  async saveConfig(config: AppConfig): Promise<AppConfig> {
    const adapter = this.getAdapter();
    if (!adapter || !adapter.isConnected()) return config;

    const engine = adapter.getEngineType();
    const params = [
      config.githubToken ?? null, config.githubOwner ?? null, config.githubRepo ?? null,
      config.gitProvider ?? "github", config.gitlabToken ?? null, config.gitlabOwner ?? null,
      config.gitlabRepo ?? null, config.trelloKey ?? null, config.trelloToken ?? null,
      config.trelloBoardId ?? null, config.trelloToDoListId ?? null, config.trelloInProgressListId ?? null,
      config.trelloDoneListId ?? null, config.leaderPassword ?? null, config.leaderName ?? null,
      config.leaderGithubUsername ?? null, config.leaderAvatarUrl ?? null, config.leaderEmail ?? null,
      config.passwordLastChanged ?? null, config.leaderSlackUsername ?? null,
      config.dbProvider ?? "sqlite", config.dbHost ?? null, config.dbPort ?? null,
      config.dbUser ?? null, config.dbPassword ?? null, config.dbName ?? null,
      config.smtpPassword ?? null, new Date().toISOString()
    ];

    if (engine === "sqlite") {
      await adapter.execute(`
        INSERT INTO app_config (
          id, github_token, github_owner, github_repo, git_provider, gitlab_token, gitlab_owner, gitlab_repo,
          trello_key, trello_token, trello_board_id, trello_to_do_list_id, trello_in_progress_list_id, trello_done_list_id,
          leader_password, leader_name, leader_github_username, leader_avatar_url, leader_email, password_last_changed, leader_slack_username,
          db_provider, db_host, db_port, db_user, db_password, db_name, smtp_password, updated_at
        ) VALUES (1, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(id) DO UPDATE SET
          github_token = excluded.github_token, github_owner = excluded.github_owner, github_repo = excluded.github_repo,
          git_provider = excluded.git_provider, gitlab_token = excluded.gitlab_token, gitlab_owner = excluded.gitlab_owner,
          gitlab_repo = excluded.gitlab_repo, trello_key = excluded.trello_key, trello_token = excluded.trello_token,
          trello_board_id = excluded.trello_board_id, trello_to_do_list_id = excluded.trello_to_do_list_id,
          trello_in_progress_list_id = excluded.trello_in_progress_list_id, trello_done_list_id = excluded.trello_done_list_id,
          leader_password = excluded.leader_password, leader_name = excluded.leader_name,
          leader_github_username = excluded.leader_github_username, leader_avatar_url = excluded.leader_avatar_url,
          leader_email = excluded.leader_email, password_last_changed = excluded.password_last_changed,
          leader_slack_username = excluded.leader_slack_username, db_provider = excluded.db_provider,
          db_host = excluded.db_host, db_port = excluded.db_port, db_user = excluded.db_user,
          db_password = excluded.db_password, db_name = excluded.db_name, smtp_password = excluded.smtp_password,
          updated_at = excluded.updated_at
      `, params);
    } else if (engine === "postgres") {
      await adapter.execute(`
        INSERT INTO app_config (
          id, github_token, github_owner, github_repo, git_provider, gitlab_token, gitlab_owner, gitlab_repo,
          trello_key, trello_token, trello_board_id, trello_to_do_list_id, trello_in_progress_list_id, trello_done_list_id,
          leader_password, leader_name, leader_github_username, leader_avatar_url, leader_email, password_last_changed, leader_slack_username,
          db_provider, db_host, db_port, db_user, db_password, db_name, smtp_password, updated_at
        ) VALUES (1, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(id) DO UPDATE SET
          github_token = EXCLUDED.github_token, github_owner = EXCLUDED.github_owner, github_repo = EXCLUDED.github_repo,
          git_provider = EXCLUDED.git_provider, gitlab_token = EXCLUDED.gitlab_token, gitlab_owner = EXCLUDED.gitlab_owner,
          gitlab_repo = EXCLUDED.gitlab_repo, trello_key = EXCLUDED.trello_key, trello_token = EXCLUDED.trello_token,
          trello_board_id = EXCLUDED.trello_board_id, trello_to_do_list_id = EXCLUDED.trello_to_do_list_id,
          trello_in_progress_list_id = EXCLUDED.trello_in_progress_list_id, trello_done_list_id = EXCLUDED.trello_done_list_id,
          leader_password = EXCLUDED.leader_password, leader_name = EXCLUDED.leader_name,
          leader_github_username = EXCLUDED.leader_github_username, leader_avatar_url = EXCLUDED.leader_avatar_url,
          leader_email = EXCLUDED.leader_email, password_last_changed = EXCLUDED.password_last_changed,
          leader_slack_username = EXCLUDED.leader_slack_username, db_provider = EXCLUDED.db_provider,
          db_host = EXCLUDED.db_host, db_port = EXCLUDED.db_port, db_user = EXCLUDED.db_user,
          db_password = EXCLUDED.db_password, db_name = EXCLUDED.db_name, smtp_password = EXCLUDED.smtp_password,
          updated_at = EXCLUDED.updated_at
      `, params);
    } else {
      await adapter.execute(`
        INSERT INTO app_config (
          id, github_token, github_owner, github_repo, git_provider, gitlab_token, gitlab_owner, gitlab_repo,
          trello_key, trello_token, trello_board_id, trello_to_do_list_id, trello_in_progress_list_id, trello_done_list_id,
          leader_password, leader_name, leader_github_username, leader_avatar_url, leader_email, password_last_changed, leader_slack_username,
          db_provider, db_host, db_port, db_user, db_password, db_name, smtp_password, updated_at
        ) VALUES (1, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ON DUPLICATE KEY UPDATE
          github_token = VALUES(github_token), github_owner = VALUES(github_owner), github_repo = VALUES(github_repo),
          git_provider = VALUES(git_provider), gitlab_token = VALUES(gitlab_token), gitlab_owner = VALUES(gitlab_owner),
          gitlab_repo = VALUES(gitlab_repo), trello_key = VALUES(trello_key), trello_token = VALUES(trello_token),
          trello_board_id = VALUES(trello_board_id), trello_to_do_list_id = VALUES(trello_to_do_list_id),
          trello_in_progress_list_id = VALUES(trello_in_progress_list_id), trello_done_list_id = VALUES(trello_done_list_id),
          leader_password = VALUES(leader_password), leader_name = VALUES(leader_name),
          leader_github_username = VALUES(leader_github_username), leader_avatar_url = VALUES(leader_avatar_url),
          leader_email = VALUES(leader_email), password_last_changed = VALUES(password_last_changed),
          leader_slack_username = VALUES(leader_slack_username), db_provider = VALUES(db_provider),
          db_host = VALUES(db_host), db_port = VALUES(db_port), db_user = VALUES(db_user),
          db_password = VALUES(db_password), db_name = VALUES(db_name), smtp_password = VALUES(smtp_password),
          updated_at = VALUES(updated_at)
      `, params);
    }

    return config;
  }
}
