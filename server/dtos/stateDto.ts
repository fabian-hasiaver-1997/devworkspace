import { ServerState, AppConfig } from "../../src/types";

/**
 * DTO Sanitizer for App Configuration
 * Ensures sensitive API tokens, passwords, and secrets are masked or scrubbed before sending responses.
 */
export function getSanitizedConfig(config: AppConfig, isLeader: boolean): AppConfig {
  if (!config) return {} as AppConfig;

  if (isLeader) {
    // Leader gets configuration metadata, but sensitive plaintext secrets are safely masked
    return {
      ...config,
      githubToken: config.githubToken ? "ghp_****" + (config.githubToken.length > 4 ? config.githubToken.slice(-4) : "") : "",
      gitlabToken: config.gitlabToken ? "glpat-****" + (config.gitlabToken.length > 4 ? config.gitlabToken.slice(-4) : "") : "",
      trelloKey: config.trelloKey ? "****" + (config.trelloKey.length > 4 ? config.trelloKey.slice(-4) : "") : "",
      trelloToken: config.trelloToken ? "ATTA****" + (config.trelloToken.length > 4 ? config.trelloToken.slice(-4) : "") : "",
      leaderPassword: "", // Never leak passwords
      smtpPassword: config.smtpPassword ? "******" : "",
      slackBotToken: config.slackBotToken ? "xoxb-****" + (config.slackBotToken.length > 4 ? config.slackBotToken.slice(-4) : "") : "",
      slackAppToken: config.slackAppToken ? "xapp-****" + (config.slackAppToken.length > 4 ? config.slackAppToken.slice(-4) : "") : "",
      slackSigningSecret: config.slackSigningSecret ? "******" : "",
    };
  }

  // Developer role receives only public metadata needed for UI display
  return {
    gitProvider: config.gitProvider || "github",
    githubOwner: config.githubOwner || "",
    githubRepo: config.githubRepo || "",
    githubToken: "",
    gitlabOwner: config.gitlabOwner || "",
    gitlabRepo: config.gitlabRepo || "",
    gitlabToken: "",
    trelloBoardId: config.trelloBoardId || "",
    trelloKey: "",
    trelloToken: "",
    trelloToDoListId: config.trelloToDoListId || "",
    trelloInProgressListId: config.trelloInProgressListId || "",
    trelloDoneListId: config.trelloDoneListId || "",
    leaderName: config.leaderName || "Project Leader",
    leaderGithubUsername: config.leaderGithubUsername || "",
    leaderAvatarUrl: config.leaderAvatarUrl || "",
    leaderEmail: config.leaderEmail || "",
    leaderPassword: "",
    passwordLastChanged: config.passwordLastChanged || "",
    slackBotToken: "",
    slackAppToken: "",
    slackSigningSecret: "",
    smtpPassword: ""
  };
}

/**
 * DTO Sanitizer for Full Server State
 */
export function getSanitizedState(state: ServerState, userRole?: string, userId?: string): ServerState {
  const isLeader = userRole === "project_leader" || userRole === "leader";

  const sanitizedWorkers = (state.workers || []).map(w => ({
    id: w.id,
    name: w.name,
    provider: w.provider,
    githubUsername: w.githubUsername,
    gitlabUsername: w.gitlabUsername,
    avatarUrl: w.avatarUrl,
    isApproved: w.isApproved,
    specialty: w.specialty,
    status: w.status,
    email: isLeader || w.id === userId ? w.email : `${w.name.toLowerCase().replace(/\s+/g, ".")}@devworkspace.local`
  }));

  return {
    config: getSanitizedConfig(state.config, isLeader),
    workers: sanitizedWorkers,
    tasks: state.tasks || [],
    logs: state.logs || [],
    messages: state.messages || []
  };
}
