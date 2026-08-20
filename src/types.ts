/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

export interface ProjectConfig {
  id: string;
  name: string;
  repo: string;
  owner: string;
  boardId: string;
  provider?: "github" | "gitlab";
  description?: string;
  status?: "activo" | "en_desarrollo" | "completado" | "pausado";
  defaultBranch?: string;
  priority?: "alta" | "media" | "baja" | "urgente";
  assignedWorkerIds?: string[];
  createdAt?: string;
  updatedAt?: string;
  leaderName?: string;
  documentationUrl?: string;
}

export interface AppConfig {
  githubToken: string;
  githubOwner: string;
  githubRepo: string;
  gitProvider?: "github" | "gitlab";
  gitlabToken?: string;
  gitlabOwner?: string;
  gitlabRepo?: string;
  trelloKey: string;
  trelloToken: string;
  trelloBoardId: string;
  trelloToDoListId: string;
  trelloInProgressListId: string;
  trelloDoneListId: string;
  leaderPassword?: string;
  leaderName?: string;
  leaderGithubUsername?: string;
  leaderAvatarUrl?: string;
  leaderEmail?: string;
  passwordLastChanged?: string;
  leaderSlackUsername?: string;
  slackBotToken?: string;
  slackAppToken?: string;
  slackSigningSecret?: string;
  slackWebhookUrl?: string;
  leaderBio?: string;
  companyName?: string;
  smtpPassword?: string;
  dbProvider?: "json" | "mysql" | "postgres" | "sqlite";
  dbHost?: string;
  dbPort?: string;
  dbUser?: string;
  dbPassword?: string;
  dbName?: string;
  projects?: ProjectConfig[];
  activeProjectId?: string;
}

export interface ChatMessage {
  id: string;
  senderId?: string; // "leader" or workerId
  senderName: string;
  senderAvatarUrl?: string;
  text: string;
  createdAt: string;
  isSystem?: boolean;
  channel?: string;
  slackTs?: string;
}

export interface WorkerProfile {
  id: string; // Trello member ID
  name: string;
  githubUsername?: string;
  gitlabUsername?: string;
  provider?: "github" | "gitlab";
  avatarUrl?: string;
  email?: string;
  slackUsername?: string;
  isApproved?: boolean;
  specialty?: string;
  status?: "available" | "busy" | "away";
  favoriteIde?: IdeType;
  bio?: string;
}

export interface Task {
  id: string; // Trello Card ID
  title: string;
  description: string;
  listId: string;
  listName: string;
  assigneeId: string | null;
  branchName: string | null;
  githubPrNumber: number | null;
  githubPrUrl: string | null;
  trelloUrl?: string;
  updatedAt: string;
  workerCompleted?: boolean;
  priority?: "baja" | "media" | "alta" | "urgente";
  tags?: string[];
  projectId?: string;
  pipelineStatus?: "success" | "running" | "failed" | "queued";
  estimateHours?: number;
}

export interface BranchLog {
  id: string;
  taskId: string;
  taskTitle: string;
  branchName: string;
  createdByName: string;
  createdAt: string;
  status: "created" | "pr_created" | "merged";
}

export type IdeType = "vscode" | "cursor" | "webstorm" | "terminal";

export interface ServerState {
  config: AppConfig;
  workers: WorkerProfile[];
  tasks: Task[];
  logs: BranchLog[];
  messages?: ChatMessage[];
}

export interface SlackChannel {
  id: string;
  name: string;
  isPrivate?: boolean;
  isMember?: boolean;
  topic?: string;
  purpose?: string;
  numMembers?: number;
}

export interface SlackUser {
  id: string;
  name: string;
  realName?: string;
  avatarUrl?: string;
  isBot?: boolean;
  isOnline?: boolean;
  statusText?: string;
}

export interface SlackReaction {
  emoji: string;
  count: number;
  users: string[];
}

export interface SlackMessage {
  id: string;
  channelId: string;
  userId: string;
  username: string;
  userAvatar?: string;
  text: string;
  ts: string;
  threadTs?: string;
  replyCount?: number;
  reactions?: SlackReaction[];
  isEdited?: boolean;
  createdAt: string;
  isBot?: boolean;
}

export interface SlackIntegrationStatus {
  isConnected: boolean;
  botConnected: boolean;
  socketModeConnected: boolean;
  botUserId?: string;
  botName?: string;
  teamName?: string;
  teamId?: string;
  error?: string;
}
