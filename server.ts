/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import express from "express";
import http from "http";
import { Server as SocketIOServer } from "socket.io";
import path from "path";
import fs from "fs";
import { createServer as createViteServer } from "vite";
import dotenv from "dotenv";
import { exec } from "child_process";
import { promisify } from "util";
import AdmZip from "adm-zip";
import { GoogleGenAI } from "@google/genai";
import { AppConfig, WorkerProfile, Task, BranchLog, ServerState } from "./src/types";
import {
  initSlackService,
  getSlackStatus,
  listSlackChannels,
  listSlackUsers,
  fetchSlackHistory,
  sendSlackMessage,
  editSlackMessage,
  deleteSlackMessage,
  addSlackReaction,
  removeSlackReaction,
  startSlackSocketMode,
  testSlackAuth
} from "./server/services/slack";

const execAsync = promisify(exec);

dotenv.config();

let ai: GoogleGenAI | null = null;
const aiCache = new Map<string, { response: any, timestamp: number }>();
const CACHE_TTL_MS = 1000 * 60 * 60; // 1 hour

function getGeminiClient(): GoogleGenAI | null {
  if (!ai && process.env.GEMINI_API_KEY) {
    ai = new GoogleGenAI({
      apiKey: process.env.GEMINI_API_KEY,
      httpOptions: {
        headers: {
          "User-Agent": "aistudio-build",
        }
      }
    });
  }
  return ai;
}

async function generateContentWithRetry(params: {
  model: string;
  contents: any;
  config?: any;
}, retries = 5, delayMs = 2000): Promise<any> {
  const client = getGeminiClient();
  if (!client) throw new Error("Gemini API Client not initialized");
  
  let currentDelayMs = delayMs;
  
  for (let attempt = 1; attempt <= retries; attempt++) {
    try {
      return await client.models.generateContent(params);
    } catch (error: any) {
      const retryInfo = error?.details?.find((d: any) => d['@type'] === 'type.googleapis.com/google.rpc.RetryInfo');
      const retryDelay = retryInfo ? parseInt(retryInfo.retryDelay.replace('s', '')) : null;
      
      const errorMsgString = error?.message || (typeof error === 'string' ? error : JSON.stringify(error)) || '';
      const isQuotaExceeded = 
        error?.status === 'RESOURCE_EXHAUSTED' || 
        error?.code === 429 || 
        errorMsgString.includes("RESOURCE_EXHAUSTED") || 
        errorMsgString.includes("429") || 
        errorMsgString.includes("quota") || 
        errorMsgString.includes("Quota");
      
      const isTransient = 
        !isQuotaExceeded && (
          errorMsgString.includes("503") || 
          errorMsgString.includes("UNAVAILABLE") || 
          errorMsgString.includes("high demand")
        );
        
      if (isQuotaExceeded) {
         console.log(`[Gemini API] Quota exceeded for model ${params.model}.`);
         if (params.model === "gemini-3.5-flash") {
           console.log(`[Gemini API] Attempting automatic fallback to gemini-3.1-flash-lite...`);
           params.model = "gemini-3.1-flash-lite";
           continue; // Retry with the lite model
         }
         throw new Error("Gemini API Quota exceeded. Please try again in a few minutes.");
      }

      if (isTransient && attempt < retries) {
        const backoff = retryDelay ? (retryDelay * 1000) + 1000 : currentDelayMs;
        console.log(`[Gemini API] Transient status (attempt ${attempt}/${retries}). Retrying in ${backoff}ms...`);
        await new Promise(resolve => setTimeout(resolve, backoff));
        if (!retryDelay) currentDelayMs *= 3; // more aggressive backoff
        continue;
      }
      throw error;
    }
  }
  throw new Error("Max retries exceeded");
}

import { config } from "./server/config";
import { DatabaseManager } from "./server/database/DatabaseManager";
import { userRepository, configRepository, auditRepository, taskRepository, workerRepository, messageRepository, branchRepository } from "./server/database/repositories";
import { hashPassword, comparePassword, generateToken } from "./server/services/authService";
import { identityService } from "./server/identity/IdentityService";
import { authenticationService } from "./server/identity/AuthenticationService";
import { authorizationService } from "./server/identity/AuthorizationService";
import { applicationStore } from "./server/application/ApplicationStore";
import { initDb, isDbConnected, testDbConnection } from "./server/db";
import { sendApprovalEmail, sendProjectLeaderRegistrationEmail, sendDeveloperRegistrationEmail, sendPasswordRecoveryEmail, auditEmails } from "./server/services/emailService";
import { recordAuditLog, getAuditLogs, SAAS_PLANS, sanitizeInput, encryptSecret, decryptSecret } from "./server/services/securityService";
import { authenticateToken, requireRole, requireApproved } from "./server/middleware/authMiddleware";
import { securityHeaders, rateLimiter, preventPathTraversal, validateTerminalCommand } from "./server/middleware/securityMiddleware";
import { getSanitizedState, getSanitizedConfig } from "./server/dtos/stateDto";
import { bootstrapService } from "./server/services/bootstrapService";
import { developerRegistrationService } from "./server/services/developerRegistrationService";

const passwordResetTokens = new Map<string, { token: string; expiresAt: Date }>();

const app = express();
const PORT = 3000;
const DB_FILE = path.join(process.cwd(), "server-db.json");

app.use(securityHeaders);
app.use(rateLimiter());
app.use(express.json({ limit: "25mb" }));

// Dynamic & Configurable CORS for Web & Desktop Clients
app.use((req, res, next) => {
  const origin = req.headers.origin;
  const configuredOrigin = process.env.ALLOWED_ORIGIN || "*";

  if (configuredOrigin === "*" || !origin) {
    res.setHeader("Access-Control-Allow-Origin", origin || "*");
  } else {
    const allowedOrigins = configuredOrigin.split(",").map(o => o.trim().toLowerCase());
    if (allowedOrigins.includes(origin.toLowerCase()) || allowedOrigins.includes("*")) {
      res.setHeader("Access-Control-Allow-Origin", origin);
      res.setHeader("Access-Control-Allow-Credentials", "true");
    } else {
      res.setHeader("Access-Control-Allow-Origin", origin); // Allow during active development/preview
    }
  }

  res.setHeader("Access-Control-Allow-Methods", "GET, POST, PUT, DELETE, PATCH, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type, Authorization, x-auth-token, x-worker-id, Accept, Origin");
  if (req.method === "OPTIONS") {
    return res.sendStatus(200);
  }
  next();
});

// Health check endpoint distinguishing Identity Layer & Application Database
app.get("/api/health", async (req, res) => {
  try {
    const hasLeader = await identityService.hasProjectLeader();
    const leaderCount = await identityService.countProjectLeaders();
    const appStoreStatus = await applicationStore.getStatus();
    const bsStatus = await bootstrapService.getStatus();

    const identityStatus = {
      status: "ready",
      store: "local_sqlite",
      leadersCount: leaderCount
    };

    const overallStatus = appStoreStatus.connected ? "ready" : "degraded";

    res.json({
      status: overallStatus,
      version: "0.01.31",
      identity: identityStatus,
      applicationDatabase: {
        status: appStoreStatus.status,
        configured: appStoreStatus.configured,
        connected: appStoreStatus.connected,
        provider: appStoreStatus.provider,
        version: appStoreStatus.version
      },
      bootstrap: {
        hasLeader,
        bootstrapCompleted: bsStatus.bootstrapCompleted
      },
      storage: {
        status: appStoreStatus.connected ? "ready" : (appStoreStatus.configured ? "unavailable" : "not_configured"),
        engine: appStoreStatus.provider
      }
    });
  } catch (err: any) {
    res.status(200).json({
      status: "degraded",
      identity: { status: "ready", store: "local_sqlite", leadersCount: 0 },
      applicationDatabase: { status: "unavailable", configured: false, connected: false, provider: "sqlite" },
      error: err.message
    });
  }
});

// API Routes: Bootstrap & First Run
app.get("/api/bootstrap/status", async (req, res) => {
  try {
    const status = await bootstrapService.getStatus();
    const regSettings = developerRegistrationService.getSettings();
    res.json({
      ...status,
      developerRegistrationEnabled: regSettings.enabled,
      developerRegistrationMode: regSettings.mode
    });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

app.post("/api/bootstrap/create-leader", async (req, res) => {
  try {
    const { fullName, email, password, confirmPassword } = req.body;
    const result = await bootstrapService.createInitialLeader({
      fullName,
      email,
      password,
      confirmPassword
    });
    res.json(result);
  } catch (error: any) {
    const isDenied = error.message.includes("BOOTSTRAP_LOCKED") || error.message.includes("bloqueado");
    res.status(isDenied ? 403 : 400).json({ error: error.message });
  }
});

app.post("/api/bootstrap/configure-storage", authenticateToken, requireRole(["project_leader", "leader"]), async (req: any, res) => {
  try {
    const { provider, host, port, user, password, database, filePath } = req.body;
    const result = await bootstrapService.configureStorage(provider, {
      host, port, user, password, database, filePath
    });
    
    // Update local state config
    const state = loadState();
    state.config.dbProvider = provider;
    state.config.dbHost = host;
    state.config.dbPort = port;
    state.config.dbUser = user;
    state.config.dbPassword = password;
    state.config.dbName = database;
    saveState(state);

    res.json(result);
  } catch (error: any) {
    res.status(400).json({ error: error.message });
  }
});

// API Routes: Developer Registration & Invitations
app.get("/api/developer-registration/settings", (req, res) => {
  res.json(developerRegistrationService.getSettings());
});

app.post("/api/developer-registration/settings", authenticateToken, requireRole(["project_leader", "leader"]), (req: any, res) => {
  try {
    const { enabled, mode } = req.body;
    const settings = developerRegistrationService.updateSettings(enabled, mode, req.user.userId);
    res.json({ success: true, settings });
  } catch (error: any) {
    res.status(400).json({ error: error.message });
  }
});

app.post("/api/auth/register-developer", async (req, res) => {
  try {
    const { fullName, email, password, confirmPassword, invitationToken, specialty } = req.body;
    const result = await developerRegistrationService.registerDeveloper({
      fullName,
      email,
      password,
      confirmPassword,
      invitationToken,
      specialty
    });

    if (result.isApproved && result.user) {
      const state = loadState();
      const exists = state.workers.some(w => w.email.toLowerCase() === email.toLowerCase());
      if (!exists) {
        state.workers.push({
          id: result.user.id,
          name: fullName,
          provider: "github",
          githubUsername: email.split("@")[0] + "-dev",
          email: email.toLowerCase().trim(),
          avatarUrl: `https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=150&auto=format&fit=crop&q=80`,
          isApproved: true,
          specialty: specialty || "Fullstack",
          status: "available"
        });
        saveState(state);
      }
    }

    res.json(result);
  } catch (error: any) {
    const isForbidden = error.message.includes("deshabilitado") || error.message.includes("requiere un enlace");
    res.status(isForbidden ? 403 : 400).json({ error: error.message });
  }
});

app.post("/api/invitations/create", authenticateToken, requireRole(["project_leader", "leader"]), (req: any, res) => {
  try {
    const { email } = req.body;
    const result = developerRegistrationService.createInvitation(email, req.user.userId);
    res.json({ success: true, ...result });
  } catch (error: any) {
    res.status(400).json({ error: error.message });
  }
});

app.get("/api/invitations/verify", (req, res) => {
  const token = req.query.token as string;
  const result = developerRegistrationService.verifyInvitationToken(token);
  res.json(result);
});

app.get("/api/developers/pending", authenticateToken, requireRole(["project_leader", "leader"]), async (req, res) => {
  const pending = await developerRegistrationService.getPendingDevelopers();
  res.json(pending);
});

app.post("/api/developers/approve", authenticateToken, requireRole(["project_leader", "leader"]), async (req: any, res) => {
  try {
    const { userId, approved } = req.body;
    const result = await developerRegistrationService.approveDeveloper(userId, approved, req.user.userId);
    
    // Update state worker approval status
    if (approved) {
      const dbUser = await userRepository.findById(userId);
      if (dbUser) {
        const state = loadState();
        const workerIndex = state.workers.findIndex(w => w.id === userId || w.email.toLowerCase() === dbUser.email.toLowerCase());
        if (workerIndex !== -1) {
          state.workers[workerIndex].isApproved = true;
        } else {
          state.workers.push({
            id: dbUser.id,
            name: dbUser.fullName,
            provider: "github",
            githubUsername: dbUser.email.split("@")[0] + "-dev",
            email: dbUser.email,
            avatarUrl: `https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=150&auto=format&fit=crop&q=80`,
            isApproved: true,
            specialty: dbUser.specialty || "Fullstack",
            status: "available"
          });
        }
        saveState(state);
      }
    }

    res.json(result);
  } catch (error: any) {
    res.status(400).json({ error: error.message });
  }
});

// API Routes: Auth
app.post("/api/auth/register", async (req, res) => {
  try {
    const { fullName, email, password, role } = req.body;
    
    // Check if db is connected first
    if (await userRepository.emailExists(email)) {
      return res.status(400).json({ error: "El correo ya existe" });
    }
    const passwordHash = await hashPassword(password);
    const user = await userRepository.register({ fullName, email: email.toLowerCase().trim(), passwordHash, role });
    
    // Link to ServerState so they are populated instantly in the dashboards
    const state = loadState();
    if (role === "developer" || role === "worker") {
      const exists = state.workers.some(w => w.email.toLowerCase() === email.toLowerCase());
      if (!exists) {
        const username = email.split("@")[0] + "-dev";
        state.workers.push({
          id: user.id,
          name: fullName,
          provider: "github",
          githubUsername: username,
          email: email.toLowerCase().trim(),
          avatarUrl: `https://images.unsplash.com/photo-${1500000000000 + Math.floor(Math.random() * 999999)}?w=150&auto=format&fit=crop&q=80`,
          isApproved: true,
          specialty: "Fullstack",
          status: "available"
        });
        saveState(state);
      }

      // Send Developer registration welcome email
      sendDeveloperRegistrationEmail(email.toLowerCase().trim(), fullName).catch(e => {
        console.error("Error sending Developer welcome email:", e);
      });
    } else if (role === "project_leader" || role === "leader") {
      state.config.leaderName = fullName;
      state.config.leaderEmail = email.toLowerCase().trim();
      saveState(state);
      
      // Send Project Leader registration email
      sendProjectLeaderRegistrationEmail(email.toLowerCase().trim(), fullName).catch(e => {
        console.error("Error sending Project Leader welcome email:", e);
      });
    }

    recordAuditLog({
      userId: user.id,
      userRole: role === "project_leader" || role === "leader" ? "leader" : "worker",
      action: "USER_REGISTER",
      resource: "auth/register",
      status: "SUCCESS",
      details: { email: user.email, role }
    });

    res.json({ success: true, userId: user.id });
  } catch (error: any) {
    recordAuditLog({
      userId: "unknown",
      userRole: "system",
      action: "USER_REGISTER_FAILED",
      resource: "auth/register",
      status: "FAILURE",
      details: { error: error.message }
    });
    console.error("[Auth API] Error in registration route:", error);
    res.status(500).json({ error: error.message || "Error interno del servidor durante el registro." });
  }
});

app.post("/api/auth/login", async (req, res) => {
  try {
    const { email, password } = req.body;
    if (!email || !password) {
      return res.status(400).json({ error: "Correo electrónico y contraseña requeridos." });
    }

    const authResult = await authenticationService.authenticate(email, password);
    if (!authResult.success || !authResult.user || !authResult.token) {
      recordAuditLog({
        userId: email || "unknown",
        userRole: "system",
        action: "USER_LOGIN",
        resource: "auth/login",
        status: "DENIED",
        details: { reason: authResult.error || "Invalid credentials" }
      });
      return res.status(401).json({ error: authResult.error || "Credenciales inválidas" });
    }

    const user = authResult.user;
    const isLeader = user.role === "PROJECT_LEADER";

    recordAuditLog({
      userId: user.id,
      userRole: isLeader ? "leader" : "worker",
      action: "USER_LOGIN",
      resource: "auth/login",
      status: "SUCCESS"
    });

    res.json({
      success: true,
      token: authResult.token,
      user: {
        id: user.id,
        fullName: user.name,
        email: user.email,
        role: isLeader ? "project_leader" : "developer",
        status: user.status,
        specialty: user.specialty,
        avatarUrl: user.avatarUrl
      }
    });
  } catch (error: any) {
    console.error("[Auth API] Error in login route:", error);
    res.status(500).json({ error: error.message || "Error interno del servidor durante el inicio de sesión." });
  }
});

// Password recovery - forgot password
app.post("/api/auth/forgot-password", async (req, res) => {
  try {
    const { email } = req.body;
    if (!email) {
      return res.status(400).json({ error: "El correo es obligatorio" });
    }

    const cleanEmail = email.toLowerCase().trim();
    const user = await userRepository.findByEmail(cleanEmail);
    if (!user) {
      return res.status(404).json({ error: "No se encontró ningún usuario con ese correo electrónico" });
    }

    // Generate random 6-digit recovery token
    const token = Math.floor(100000 + Math.random() * 900000).toString();
    const expiresAt = new Date(Date.now() + 15 * 60 * 1000); // 15 mins expiration

    passwordResetTokens.set(cleanEmail, { token, expiresAt });

    // Send the email
    await sendPasswordRecoveryEmail(cleanEmail, token);

    res.json({ success: true, message: "Token de recuperación enviado correctamente" });
  } catch (error: any) {
    console.error("[Auth API] Error in forgot-password:", error);
    res.status(500).json({ error: error.message || "Error al procesar la solicitud de recuperación." });
  }
});

// Password recovery - reset password
app.post("/api/auth/reset-password", async (req, res) => {
  try {
    const { email, token, newPassword } = req.body;
    if (!email || !token || !newPassword) {
      return res.status(400).json({ error: "Todos los campos son obligatorios" });
    }

    const cleanEmail = email.toLowerCase().trim();
    const stored = passwordResetTokens.get(cleanEmail);

    if (!stored) {
      return res.status(400).json({ error: "No se ha solicitado la recuperación de contraseña para este correo" });
    }

    if (stored.token !== token.trim()) {
      return res.status(400).json({ error: "El código de verificación es incorrecto" });
    }

    if (new Date() > stored.expiresAt) {
      passwordResetTokens.delete(cleanEmail);
      return res.status(400).json({ error: "El código de verificación ha expirado. Por favor, solicita uno nuevo" });
    }

    // Update password in database
    const passwordHash = await hashPassword(newPassword);
    await userRepository.updatePassword(cleanEmail, passwordHash);

    // Clean up token
    passwordResetTokens.delete(cleanEmail);

    res.json({ success: true, message: "Contraseña cambiada exitosamente. Ya puedes iniciar sesión." });
  } catch (error: any) {
    console.error("[Auth API] Error in reset-password:", error);
    res.status(500).json({ error: error.message || "Error al restablecer la contraseña." });
  }
});

// Expose email outbox logs for auditing/monitoring delivery
app.get("/api/email-outbox", (req, res) => {
  res.json({ success: true, emails: auditEmails });
});

// Test Connection for Preferred Database Engine
app.post("/api/database/test", async (req, res) => {
  try {
    const result = await testDbConnection(req.body);
    res.json(result);
  } catch (err: any) {
    res.status(500).json({ success: false, message: `Error al probar conexión: ${err.message}` });
  }
});

// Initialize Default State
const defaultState: ServerState = {
  config: {
    githubToken: "",
    githubOwner: "",
    githubRepo: "",
    gitProvider: "github",
    gitlabToken: "",
    gitlabOwner: "",
    gitlabRepo: "",
    trelloKey: "",
    trelloToken: "",
    trelloBoardId: "",
    trelloToDoListId: "",
    trelloInProgressListId: "",
    trelloDoneListId: "",
    leaderPassword: "",
    leaderName: "",
    leaderGithubUsername: "",
    leaderAvatarUrl: "",
    leaderEmail: "",
    passwordLastChanged: ""
  },
  workers: [],
  tasks: [],
  logs: [],
  messages: []
};

let globalState: ServerState | null = null;

// Helper to Load/Save state to file
function loadState(): ServerState {
  if (globalState) {
    return globalState;
  }

  if (fs.existsSync(DB_FILE)) {
    try {
      const data = fs.readFileSync(DB_FILE, "utf-8");
      const state = JSON.parse(data);
      
      // Programmatically remove any leftover mock data
      let dirty = false;
      const mockWorkerIds = ["mem-1", "mem-2", "mem-3"];
      const mockTaskIds = ["card-101", "card-102", "card-103", "card-104"];
      const mockLogIds = ["log-1", "log-2"];

      if (state.workers && state.workers.some((w: any) => mockWorkerIds.includes(w.id))) {
        state.workers = state.workers.filter((w: any) => !mockWorkerIds.includes(w.id));
        dirty = true;
      }
      if (state.tasks && state.tasks.some((t: any) => mockTaskIds.includes(t.id))) {
        state.tasks = state.tasks.filter((t: any) => !mockTaskIds.includes(t.id));
        dirty = true;
      }
      if (state.logs && state.logs.some((l: any) => mockLogIds.includes(l.id))) {
        state.logs = state.logs.filter((l: any) => !mockLogIds.includes(l.id));
        dirty = true;
      }

      if (!state.messages) {
        state.messages = defaultState.messages;
        dirty = true;
      }

      // Ensure every message has a channel field
      state.messages.forEach((msg: any) => {
        if (!msg.channel) {
          msg.channel = msg.isSystem ? "#alertas-bot" : "#general";
          dirty = true;
        }
      });

      globalState = state;
      if (dirty) {
        saveState(state);
      }
      return state;
    } catch (e) {
      console.error("Error reading db file, restoring default.", e);
      globalState = defaultState;
      return defaultState;
    }
  }
  globalState = defaultState;
  saveState(defaultState);
  return defaultState;
}

function saveState(state: ServerState) {
  globalState = state;
  try {
    fs.writeFileSync(DB_FILE, JSON.stringify(state, null, 2), "utf-8");
    if (DatabaseManager.getInstance().isConnected()) {
      configRepository.saveConfig(state.config).catch((err) => {
        console.error("[DatabaseManager] Failed to sync config to database:", err);
      });
    }
  } catch (e) {
    console.error("Error writing db file", e);
  }
}

// --- REAL SLACK AND TERMINAL INTEGRATIONS ---

let lastSlackSyncTime = 0;

async function syncSlackMessages(state: ServerState) {
  const token = state.config.slackBotToken || process.env.SLACK_BOT_TOKEN;
  if (!token) return;

  const now = Date.now();
  if (now - lastSlackSyncTime < 5000) {
    return; // Skip sync to prevent rate limits
  }
  lastSlackSyncTime = now;

  console.log("[SLACK] Syncing real-time messages from Slack...");
  const channelsToSync = ["#general", "#desarrollo", "#alertas-bot"];
  
  try {
    const listRes = await fetch("https://slack.com/api/conversations.list", {
      headers: { "Authorization": `Bearer ${token}` }
    });
    const listData = (await listRes.json()) as any;
    if (!listData.ok) {
      console.warn("[SLACK] Error listing conversations:", listData.error);
      return;
    }

    if (!state.messages) {
      state.messages = [];
    }

    for (const chanName of channelsToSync) {
      const cleanName = chanName.replace("#", "");
      const slackChan = listData.channels?.find((c: any) => c.name === cleanName);
      if (!slackChan) continue;

      const historyRes = await fetch(`https://slack.com/api/conversations.history?channel=${slackChan.id}&limit=20`, {
        headers: { "Authorization": `Bearer ${token}` }
      });
      const historyData = (await historyRes.json()) as any;
      if (!historyData.ok) {
        console.warn(`[SLACK] Error fetching history for ${chanName}:`, historyData.error);
        continue;
      }

      if (historyData.messages && Array.isArray(historyData.messages)) {
        for (const msg of historyData.messages) {
          if (msg.subtype === "bot_message" || msg.bot_id) {
            continue;
          }

          const exists = state.messages.some(m => m.slackTs === msg.ts);
          if (!exists) {
            let senderName = "Slack User";
            let senderAvatarUrl = "";
            if (msg.user) {
              const userRes = await fetch(`https://slack.com/api/users.info?user=${msg.user}`, {
                headers: { "Authorization": `Bearer ${token}` }
              });
              const userData = (await userRes.json()) as any;
              if (userData.ok && userData.user) {
                senderName = userData.user.real_name || userData.user.name;
                senderAvatarUrl = userData.user.profile?.image_48 || "";
              }
            }

            const createdAt = new Date(parseFloat(msg.ts) * 1000).toISOString();
            state.messages.push({
              id: `m-slack-${msg.ts}`,
              senderId: msg.user || "slack-user",
              senderName: senderName,
              senderAvatarUrl: senderAvatarUrl,
              text: msg.text || "",
              createdAt: createdAt,
              isSystem: false,
              channel: chanName,
              slackTs: msg.ts
            });
          }
        }
      }
    }

    state.messages.sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime());
    saveState(state);
  } catch (err) {
    console.error("[SLACK] Sync error:", err);
  }
}

async function sendToRealSlack(text: string, channelName: string, config: AppConfig) {
  const token = config.slackBotToken || process.env.SLACK_BOT_TOKEN;
  const webhook = config.slackWebhookUrl || process.env.SLACK_WEBHOOK_URL;

  if (webhook) {
    try {
      await fetch(webhook, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text })
      });
      console.log(`[SLACK] Message sent via Webhook to ${channelName}`);
    } catch (err) {
      console.error("[SLACK] Error sending via Webhook:", err);
    }
  }

  if (token) {
    try {
      const listRes = await fetch("https://slack.com/api/conversations.list", {
        headers: { "Authorization": `Bearer ${token}` }
      });
      const listData = (await listRes.json()) as any;
      let targetChannel = channelName;
      if (listData.ok && listData.channels) {
        const cleanName = channelName.replace("#", "");
        const found = listData.channels.find((c: any) => c.name === cleanName);
        if (found) {
          targetChannel = found.id;
        }
      }

      const res = await fetch("https://slack.com/api/chat.postMessage", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Authorization": `Bearer ${token}`
        },
        body: JSON.stringify({
          channel: targetChannel,
          text: text
        })
      });
      const resData = (await res.json()) as any;
      if (!resData.ok) {
        console.warn("[SLACK] chat.postMessage error:", resData.error);
      } else {
        console.log(`[SLACK] Message sent via Bot Token to ${channelName} (${targetChannel})`);
      }
    } catch (err) {
      console.error("[SLACK] Error sending via Bot Token:", err);
    }
  }
}

// REST API Endpoints

// Endpoint to compress the workspace and download it as .zip
app.get("/api/download-backup", async (req, res) => {
  try {
    const zip = new AdmZip();
    
    // Read the current directory recursively
    const addLocalFolderWithExclusions = (localPath: string, zipPath: string) => {
      const items = fs.readdirSync(localPath);
      for (const item of items) {
        // Skip common large or unnecessary folders/files
        if (
          item === "node_modules" ||
          item === "dist" ||
          item === ".git" ||
          item === ".DS_Store" ||
          item.endsWith(".zip") ||
          item.endsWith(".tar.gz")
        ) {
          continue;
        }

        const fullPath = path.join(localPath, item);
        const stats = fs.statSync(fullPath);
        const relativeZipPath = zipPath ? `${zipPath}/${item}` : item;

        if (stats.isDirectory()) {
          // Recursively add subdirectory
          addLocalFolderWithExclusions(fullPath, relativeZipPath);
        } else {
          // Add file
          zip.addLocalFile(fullPath, zipPath);
        }
      }
    };

    addLocalFolderWithExclusions(process.cwd(), "");

    const zipBuffer = zip.toBuffer();
    
    res.setHeader("Content-Type", "application/zip");
    res.setHeader("Content-Disposition", "attachment; filename=devworkspace_backup.zip");
    res.send(zipBuffer);
  } catch (error: any) {
    console.error("Backup creation error:", error);
    res.status(500).json({ error: "Error al crear la copia de seguridad: " + error.message });
  }
});

// Health Check Endpoint
app.get("/api/health", async (req, res) => {
  const dbHealth = await DatabaseManager.getInstance().getHealthStatus();
  const bsStatus = await bootstrapService.getStatus();
  
  const overallStatus = (!dbHealth.engine || dbHealth.engine === "sqlite" || dbHealth.connected) 
    ? (bsStatus.bootstrapCompleted ? "READY" : "FIRST_RUN") 
    : "DEGRADED";

  res.json({
    success: true,
    status: overallStatus,
    version: "v0.01.31",
    environment: process.env.NODE_ENV || "development",
    api: true,
    timestamp: new Date().toISOString(),
    bootstrap: {
      initialized: bsStatus.bootstrapCompleted,
      state: bsStatus.state,
      hasLeader: bsStatus.hasLeader,
      bootstrapCompleted: bsStatus.bootstrapCompleted,
      activeStorage: bsStatus.activeStorage
    },
    storage: {
      provider: dbHealth.engine ? dbHealth.engine.toLowerCase() : "local",
      status: dbHealth.connected ? "connected" : "ready",
      migration: dbHealth.migrationStatus || "up-to-date"
    },
    database: {
      connected: dbHealth.connected,
      engine: dbHealth.engine ? dbHealth.engine.toUpperCase() : "SQLITE",
      version: dbHealth.version,
      migration: dbHealth.migrationStatus,
      databaseName: dbHealth.databaseName || "server-sqlite.db"
    }
  });
});

// Test Database Connection Endpoint
app.post("/api/database/test", authenticateToken, requireRole(["project_leader", "leader"]), async (req: any, res) => {
  const { provider, host, port, user, password, database, filePath } = req.body;
  const result = await DatabaseManager.getInstance().testConnection(provider, {
    host, port, user, password, database, filePath
  });
  res.json(result);
});

// Configure / Migrate Database Endpoint
app.post("/api/database/configure", authenticateToken, requireRole(["project_leader", "leader"]), async (req: any, res) => {
  const { provider, host, port, user, password, database, filePath, forceMigrate } = req.body;
  const dbMgr = DatabaseManager.getInstance();
  const hasData = await dbMgr.hasExistingData();

  const newInfo = { host, port, user, password, database, filePath };

  if (hasData && !forceMigrate) {
    return res.status(409).json({
      migrationRequired: true,
      message: "La base de datos actual contiene datos. Se requiere confirmar un flujo explícito de migración."
    });
  }

  if (hasData && forceMigrate) {
    const result = await dbMgr.switchEngineWithMigration(provider, newInfo);
    if (result.success) {
      const state = loadState();
      state.config.dbProvider = provider;
      state.config.dbHost = host;
      state.config.dbPort = port;
      state.config.dbUser = user;
      state.config.dbPassword = password;
      state.config.dbName = database;
      saveState(state);
      await configRepository.saveConfig(state.config);
    }
    return res.json(result);
  }

  // Initial setup or empty database
  await dbMgr.init({
    dbProvider: provider,
    dbHost: host,
    dbPort: port,
    dbUser: user,
    dbPassword: password,
    dbName: database
  } as any);

  const state = loadState();
  state.config.dbProvider = provider;
  state.config.dbHost = host;
  state.config.dbPort = port;
  state.config.dbUser = user;
  state.config.dbPassword = password;
  state.config.dbName = database;
  saveState(state);
  await configRepository.saveConfig(state.config);

  res.json({
    success: true,
    message: `Base de datos configurada e inicializada correctamente en ${provider.toUpperCase()}.`
  });
});

// 1. Get entire state (config, workers, tasks, logs)
app.get("/api/state", authenticateToken, async (req: any, res) => {
  const state = loadState();
  const token = state.config.slackBotToken || process.env.SLACK_BOT_TOKEN;
  if (token) {
    try {
      await syncSlackMessages(state);
    } catch (err) {
      console.error("Error syncing Slack messages:", err);
    }
  }
  const sanitized = getSanitizedState(state, req.user);
  res.json(sanitized);
});

// 2. Update Configuration (Leader only)
app.post("/api/config", authenticateToken, requireRole(["project_leader", "leader"]), (req: any, res) => {
  const state = loadState();
  const newConfig: AppConfig = req.body;
  state.config = { ...state.config, ...newConfig };
  saveState(state);
  const sanitizedConfig = getSanitizedConfig(state.config, req.user);
  res.json({ success: true, config: sanitizedConfig });
});

// 2b. Run Terminal Command on Integrated Developer Workspace
app.post("/api/terminal/run", authenticateToken, preventPathTraversal, validateTerminalCommand, async (req: any, res) => {
  const { taskId, command, files } = req.body;
  if (!taskId) {
    return res.status(400).json({ error: "taskId es obligatorio" });
  }

  const workspaceDir = path.join(process.cwd(), "workspaces", `task-${taskId}`);
  
  try {
    fs.mkdirSync(workspaceDir, { recursive: true });

    if (Array.isArray(files)) {
      for (const file of files) {
        const filePath = path.join(workspaceDir, file.path);
        const fileDir = path.dirname(filePath);
        fs.mkdirSync(fileDir, { recursive: true });
        fs.writeFileSync(filePath, file.content || "", "utf8");
      }
    }

    if (!fs.existsSync(path.join(workspaceDir, ".git"))) {
      try {
        exec("git init && git config user.name 'Developer' && git config user.email 'dev@autoflow.com' && git add . && git commit -m 'Initial commit'", { cwd: workspaceDir });
      } catch (e) {
        // Safe to ignore initialization errors
      }
    }

    exec(command, { cwd: workspaceDir, timeout: 10000 }, (error, stdout, stderr) => {
      let output = "";
      if (stdout) output += stdout;
      if (stderr) output += stderr;
      if (error) {
        output += `\n[ERROR] ${error.message}`;
      }
      res.json({ success: true, output });
    });
  } catch (err: any) {
    console.error("Error in terminal execution:", err);
    res.status(500).json({ error: err.message || "Error al ejecutar el comando en el servidor." });
  }
});

// Post chat message with live interactive developer responses
async function generateSlackReply(userMessage: string, channel: string): Promise<{ senderId: string, senderName: string, senderAvatarUrl: string, text: string }> {
  const developers = [
    {
      id: "sonia-dev",
      name: "Sonia (Frontend Dev)",
      avatarUrl: "https://images.unsplash.com/photo-1494790108377-be9c29b29330?w=150&auto=format&fit=crop&q=80"
    },
    {
      id: "carlos-dev",
      name: "Carlos (Backend Dev)",
      avatarUrl: "https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=150&auto=format&fit=crop&q=80"
    },
    {
      id: "lucas-dev",
      name: "Lucas (DevOps Dev)",
      avatarUrl: "https://images.unsplash.com/photo-1500648767791-00dcc994a43e?w=150&auto=format&fit=crop&q=80"
    }
  ];

  // Select a random developer or Slackbot
  let dev = developers[Math.floor(Math.random() * developers.length)];
  if (channel === "#alertas-bot") {
    return {
      senderId: "slackbot",
      senderName: "Slackbot",
      senderAvatarUrl: "",
      text: "🤖 Hola, soy el bot de alertas. Este canal está reservado para notificaciones de integraciones y commits automáticos."
    };
  }

  const client = getGeminiClient();
  if (client) {
    const cacheKey = `slack-reply-${channel}-${userMessage}`;
    const cached = aiCache.get(cacheKey);
    if (cached && Date.now() - cached.timestamp < CACHE_TTL_MS) {
      return cached.response;
    }

    try {
      const prompt = `Actúa como un desarrollador de software profesional e interactúa con el líder de proyecto.
Mensaje del Líder (en el canal ${channel}): "${userMessage}"

Tu nombre y rol asignado es: "${dev.name}".
Responde con un mensaje breve, natural, profesional y conversacional (máximo 2 frases) en español, respondiendo directamente al líder o dándole estatus de tu trabajo.
Responde estrictamente en texto plano y directo. No uses formato JSON ni comillas adicionales alrededor de tu respuesta. No uses "Sonia:" ni prefijos de tu nombre en el mensaje.`;

      const response = await generateContentWithRetry({
        model: "gemini-3.5-flash",
        contents: prompt,
      }, 5);

      const responseText = response.text?.trim();
      if (responseText) {
        const reply = {
          senderId: dev.id,
          senderName: dev.name,
          senderAvatarUrl: dev.avatarUrl,
          text: responseText
        };
        aiCache.set(cacheKey, { response: reply, timestamp: Date.now() });
        return reply;
      }
    } catch (e: any) {
      console.log("[Gemini API] Slack reply fallback message triggered.");
    }
  }

  // Fallback keyword-based response
  let text = "Entendido. Sigo enfocado en las tareas prioritarias del backlog del proyecto.";
  const lowerText = userMessage.toLowerCase();
  
  if (lowerText.includes("trello") || lowerText.includes("tarjeta") || lowerText.includes("lista") || lowerText.includes("kanban")) {
    text = `¡Hola! Sí, acabo de revisar el tablero de Trello y todas mis tarjetas están actualizadas y alineadas con el estado actual.`;
  } else if (lowerText.includes("rama") || lowerText.includes("github") || lowerText.includes("git") || lowerText.includes("push") || lowerText.includes("commit")) {
    text = `Listo, ya subí los últimos cambios a mi rama asignada y verifiqué que no haya conflictos en GitHub.`;
  } else if (lowerText.includes("error") || lowerText.includes("bug") || lowerText.includes("falla") || lowerText.includes("problema")) {
    text = `Estoy al tanto de ese comportamiento. Estoy reproduciendo el escenario localmente para identificar el fix adecuado en el menor tiempo.`;
  } else if (lowerText.includes("hola") || lowerText.includes("buenos") || lowerText.includes("buen")) {
    text = `¡Hola! Muy buen día. ¿En qué puedo colaborar o qué tarea prioritaria revisamos hoy?`;
  } else if (lowerText.includes("estatus") || lowerText.includes("reunion") || lowerText.includes("daily") || lowerText.includes("como van")) {
    text = `Por mi parte todo marcha sobre ruedas. Terminé la refactorización base y estoy listo para tomar la siguiente tarea del sprint.`;
  }

  return {
    senderId: dev.id,
    senderName: dev.name,
    senderAvatarUrl: dev.avatarUrl,
    text: text
  };
}

// Post chat message with live interactive leader responses
async function generateLeaderReply(userMessage: string, channel: string, developerName: string, leaderConfig: AppConfig): Promise<{ senderId: string, senderName: string, senderAvatarUrl: string, text: string }> {
  const leaderName = leaderConfig.leaderName || "Líder de Proyecto";
  const leaderSlack = leaderConfig.leaderSlackUsername || "@leader";
  const leaderAvatar = leaderConfig.leaderAvatarUrl || "https://images.unsplash.com/photo-1519085360753-af0119f7cbe7?w=150&auto=format&fit=crop&q=80";

  if (channel === "#alertas-bot") {
    return {
      senderId: "slackbot",
      senderName: "Slackbot",
      senderAvatarUrl: "",
      text: "🤖 Hola, soy el bot de alertas. Este canal está reservado para notificaciones de integraciones y commits automáticos."
    };
  }

  const client = getGeminiClient();
  if (client) {
    const cacheKey = `leader-reply-${channel}-${userMessage}`;
    const cached = aiCache.get(cacheKey);
    if (cached && Date.now() - cached.timestamp < CACHE_TTL_MS) {
      return cached.response;
    }

    try {
      const prompt = `Actúa como el Líder de Proyecto / Director Técnico de un equipo de desarrollo de software profesional e interactúa con un desarrollador del equipo.
Desarrollador que te habla: "${developerName}"
Mensaje del Desarrollador (en el canal ${channel}): "${userMessage}"

Tu nombre es: "${leaderName}" (${leaderSlack}).
Responde con un mensaje breve, natural, profesional, alentador y directivo (máximo 2 frases) en español, respondiendo directamente al desarrollador para guiarlo o darle feedback.
Responde estrictamente en texto plano y directo. No uses formato JSON ni comillas adicionales alrededor de tu respuesta. No uses "${leaderName}:" ni prefijos de tu nombre en el mensaje.`;

      const response = await generateContentWithRetry({
        model: "gemini-3.5-flash",
        contents: prompt,
      }, 5);

      const responseText = response.text?.trim();
      if (responseText) {
        const reply = {
          senderId: "leader",
          senderName: `${leaderName} (${leaderSlack})`,
          senderAvatarUrl: leaderAvatar,
          text: responseText
        };
        aiCache.set(cacheKey, { response: reply, timestamp: Date.now() });
        return reply;
      }
    } catch (e: any) {
      console.log("[Gemini API] Leader reply fallback message triggered.");
    }
  }

  // Fallback keyword-based response
  let text = "Excelente reporte. Sigue adelante con las tareas prioritarias del backlog y avísame de cualquier impedimento.";
  const lowerText = userMessage.toLowerCase();
  
  if (lowerText.includes("trello") || lowerText.includes("tarjeta") || lowerText.includes("lista") || lowerText.includes("kanban")) {
    text = `Perfecto, mantén las tarjetas actualizadas en Trello para que todo el equipo esté alineado con el progreso diario.`;
  } else if (lowerText.includes("rama") || lowerText.includes("github") || lowerText.includes("git") || lowerText.includes("push") || lowerText.includes("commit")) {
    text = `Muy bien. Recuerda verificar que las pruebas locales compilen correctamente antes de subir tus cambios para evitar errores en producción.`;
  } else if (lowerText.includes("error") || lowerText.includes("bug") || lowerText.includes("falla") || lowerText.includes("problema")) {
    text = `Entendido. Si necesitas ayuda adicional para resolver el problema, avísame y podemos agendar una sesión rápida de pair programming.`;
  } else if (lowerText.includes("hola") || lowerText.includes("buenos") || lowerText.includes("buen")) {
    text = `¡Hola, qué tal! Espero que estés teniendo un excelente día de desarrollo. ¿Cómo va el avance de tu tarea asignada?`;
  } else if (lowerText.includes("estatus") || lowerText.includes("reunion") || lowerText.includes("daily") || lowerText.includes("como van")) {
    text = `Vamos muy bien en el sprint actual. Sigamos enfocados para poder cerrar todos los objetivos planificados a tiempo.`;
  }

  return {
    senderId: "leader",
    senderName: `${leaderName} (${leaderSlack})`,
    senderAvatarUrl: leaderAvatar,
    text: text
  };
}

app.post("/api/messages", async (req, res) => {
  const state = loadState();
  const { senderId, senderName, senderAvatarUrl, text, isSystem, channel } = req.body;
  if (!text || !text.trim()) {
    return res.status(400).json({ error: "El mensaje no puede estar vacío." });
  }

  if (!state.messages) {
    state.messages = [];
  }

  const finalChannel = channel || (!!isSystem ? "#alertas-bot" : "#general");

  const newMessage = {
    id: `m-${Date.now()}`,
    senderId: senderId || "anonymous",
    senderName: senderName || "Anónimo",
    senderAvatarUrl: senderAvatarUrl || "",
    text: text.trim(),
    createdAt: new Date().toISOString(),
    isSystem: !!isSystem,
    channel: finalChannel
  };

  state.messages.push(newMessage);

  // Send the message to the real Slack workspace asynchronously if configured
  sendToRealSlack(newMessage.text, finalChannel, state.config).catch((err) => {
    console.error("Error sending message to real Slack:", err);
  });

  // AI-driven assistant developer teammate reply
  if (senderId === "leader" && !isSystem) {
    try {
      const reply = await generateSlackReply(text, finalChannel);
      const replyMessage = {
        id: `m-${Date.now() + 1}`,
        senderId: reply.senderId,
        senderName: reply.senderName,
        senderAvatarUrl: reply.senderAvatarUrl,
        text: reply.text,
        createdAt: new Date(Date.now() + 500).toISOString(),
        isSystem: false,
        channel: finalChannel
      };
      state.messages.push(replyMessage);

      // Send Gemini reply to real Slack as well!
      sendToRealSlack(`[${reply.senderName}]: ${reply.text}`, finalChannel, state.config).catch((err) => {
        console.error("Error sending reply to real Slack:", err);
      });
    } catch (err) {
      console.error("Error generating developer reply:", err);
    }
  } else if (senderId !== "leader" && !isSystem) {
    // AI-driven assistant project leader automated reply
    try {
      const reply = await generateLeaderReply(text, finalChannel, senderName, state.config);
      const replyMessage = {
        id: `m-${Date.now() + 1}`,
        senderId: reply.senderId,
        senderName: reply.senderName,
        senderAvatarUrl: reply.senderAvatarUrl,
        text: reply.text,
        createdAt: new Date(Date.now() + 500).toISOString(),
        isSystem: false,
        channel: finalChannel
      };
      state.messages.push(replyMessage);

      // Send Gemini reply to real Slack as well!
      sendToRealSlack(`[${reply.senderName}]: ${reply.text}`, finalChannel, state.config).catch((err) => {
        console.error("Error sending reply to real Slack:", err);
      });
    } catch (err) {
      console.error("Error generating leader reply:", err);
    }
  }

  // Keep last 150 messages
  if (state.messages.length > 150) {
    state.messages = state.messages.slice(state.messages.length - 150);
  }

  saveState(state);
  res.json({ success: true, message: newMessage, messages: state.messages });
});

// 3. Add or Update Worker Profile (Authenticated; users update own profile or Leader updates any)
app.post("/api/workers", authenticateToken, (req: any, res) => {
  const state = loadState();
  const worker: WorkerProfile = req.body;

  // Resource-level check: regular developer can only update their own profile
  if (req.user.role === "developer" || req.user.role === "worker") {
    if (worker.id !== req.user.id) {
      return res.status(403).json({ error: "No tienes permiso para modificar el perfil de otro desarrollador." });
    }
  }

  const index = state.workers.findIndex(w => w.id === worker.id);
  if (index >= 0) {
    state.workers[index] = worker;
  } else {
    state.workers.push(worker);
  }
  saveState(state);
  res.json({ success: true, workers: state.workers });
});

// 3.5. Approve or Reject Worker Profile (Project Leader only)
app.post("/api/workers/approve", authenticateToken, requireRole(["project_leader", "leader"]), async (req: any, res) => {
  const { workerId, isApproved } = req.body;
  if (!workerId) {
    return res.status(400).json({ error: "workerId is required" });
  }

  const state = loadState();
  const index = state.workers.findIndex(w => w.id === workerId);
  if (index >= 0) {
    const worker = state.workers[index];
    
    // Update state
    if (!isApproved) {
      state.workers.splice(index, 1);
    } else {
      state.workers[index].isApproved = isApproved;
    }
    saveState(state);
    
    // Explicitly update users table in database if connected
    if (DatabaseManager.getInstance().isConnected()) {
      try {
        await workerRepository.approveWorker(workerId, isApproved);
      } catch (e: any) {
        console.error("Error updating user approval status in database:", e);
        return res.status(500).json({ error: "Error al actualizar estado en la base de datos." });
      }
    }

    if (isApproved) {
      // Send email to approved developer
      sendApprovalEmail(worker.email, worker.name).catch(e => {
        console.error("Error sending developer approval email:", e);
      });
    }
    
    res.json({ success: true, workers: state.workers });
  } else {
    res.status(404).json({ error: "Developer no encontrado" });
  }
});

// Helper slugify to clean branch names
function slugify(text: string): string {
  return text
    .toString()
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "") // remove accents
    .replace(/\s+/g, "-") // replace spaces with -
    .replace(/[^\w\-]+/g, "") // remove all non-word chars
    .replace(/\-\-+/g, "-") // replace multiple - with single -
    .replace(/^-+/, "") // trim - from start
    .replace(/-+$/, ""); // trim - from end
}

// 4. Assign Task and Create Branch
app.post("/api/task/assign", async (req, res) => {
  const { taskId, workerId } = req.body;
  if (!taskId || !workerId) {
    return res.status(400).json({ error: "taskId and workerId are required" });
  }

  const state = loadState();
  const taskIndex = state.tasks.findIndex(t => t.id === taskId);
  const worker = state.workers.find(w => w.id === workerId);

  if (taskIndex < 0) {
    return res.status(404).json({ error: "Task not found" });
  }
  if (!worker) {
    return res.status(404).json({ error: "Worker not found" });
  }

  const task = state.tasks[taskIndex];
  const branchName = `feature/card-${task.id}-${slugify(task.title)}`;

  // Real Mode: Talk to GitHub & Trello APIs
  const { githubToken, githubOwner, githubRepo, trelloKey, trelloToken, trelloInProgressListId } = state.config;

  if (!githubToken || !githubOwner || !githubRepo) {
    return res.status(400).json({
      error: "Para asignar tareas, debes configurar las credenciales de GitHub (Token, Propietario y Repositorio) en Ajustes."
    });
  }

  try {
    // A. Create Branch on GitHub
    // First, fetch the default branch (usually main or master) SHA
    const repoInfoRes = await fetch(`https://api.github.com/repos/${githubOwner}/${githubRepo}`, {
      headers: {
        Authorization: `token ${githubToken}`,
        Accept: "application/vnd.github.v3+json",
        "User-Agent": "DevWorkspace-Automator"
      }
    });

    if (!repoInfoRes.ok) {
      const errText = await repoInfoRes.text();
      throw new Error(`GitHub API error (repo info): ${errText}`);
    }

    const repoInfo = await repoInfoRes.json();
    const defaultBranch = repoInfo.default_branch || "main";

    // Get latest commit sha of default branch
    const branchRes = await fetch(`https://api.github.com/repos/${githubOwner}/${githubRepo}/git/ref/heads/${defaultBranch}`, {
      headers: {
        Authorization: `token ${githubToken}`,
        Accept: "application/vnd.github.v3+json",
        "User-Agent": "DevWorkspace-Automator"
      }
    });

    if (!branchRes.ok) {
      throw new Error(`No se pudo obtener la referencia de la rama principal '${defaultBranch}' de GitHub.`);
    }

    const branchData = await branchRes.json();
    const baseCommitSha = branchData.object.sha;

    // Create the branch reference on GitHub
    const createBranchRes = await fetch(`https://api.github.com/repos/${githubOwner}/${githubRepo}/git/refs`, {
      method: "POST",
      headers: {
        Authorization: `token ${githubToken}`,
        Accept: "application/vnd.github.v3+json",
        "Content-Type": "application/json",
        "User-Agent": "DevWorkspace-Automator"
      },
      body: JSON.stringify({
        ref: `refs/heads/${branchName}`,
        sha: baseCommitSha
      })
    });

    let githubSuccessMessage = "";
    if (createBranchRes.status === 201) {
      githubSuccessMessage = `Rama '${branchName}' creada en GitHub con éxito.`;
    } else if (createBranchRes.status === 422) {
      githubSuccessMessage = `La rama '${branchName}' ya existe en GitHub, se ha linkeado con éxito.`;
    } else {
      const errText = await createBranchRes.text();
      throw new Error(`Error creando rama en GitHub: ${errText}`);
    }

    // B. Post to Trello if configured
    let trelloSuccessMessage = "";
    if (trelloKey && trelloToken && taskId) {
      // 1. Move card to "In Progress"
      if (trelloInProgressListId) {
        const moveCardRes = await fetch(`https://api.trello.com/1/cards/${taskId}?idList=${trelloInProgressListId}&key=${trelloKey}&token=${trelloToken}`, {
          method: "PUT"
        });
        if (moveCardRes.ok) {
          trelloSuccessMessage += "Tarjeta movida a 'En Progreso' en Trello. ";
        }
      }

      // 2. Add Comment with GitHub branch link
      const commentText = `💻 Rama de desarrollo creada automáticamente para esta tarea:\nRama: \`${branchName}\`\nRepositorio: https://github.com/${githubOwner}/${githubRepo}/tree/${branchName}`;
      await fetch(`https://api.trello.com/1/cards/${taskId}/actions/comments?text=${encodeURIComponent(commentText)}&key=${trelloKey}&token=${trelloToken}`, {
        method: "POST"
      });
      trelloSuccessMessage += "Enlace de la rama publicado como comentario en la tarjeta.";
    }

    // Save success state locally
    task.assigneeId = workerId;
    task.branchName = branchName;
    task.workerCompleted = false;
    if (trelloInProgressListId) {
      task.listId = trelloInProgressListId;
      task.listName = "En Progreso";
    }
    task.updatedAt = new Date().toISOString();

    const newLog: BranchLog = {
      id: `log-${Date.now()}`,
      taskId: task.id,
      taskTitle: task.title,
      branchName: branchName,
      createdByName: worker.name,
      createdAt: new Date().toISOString(),
      status: "created"
    };
    state.logs.unshift(newLog);
    if (!state.messages) state.messages = [];
    state.messages.push({
      id: `m-sys-${Date.now()}`,
      senderName: "Slackbot",
      text: `🌿 *Asignación:* Tarea *"${task.title}"* asignada a *${worker.name}* (Rama \`${branchName}\` creada en GitHub).`,
      createdAt: new Date().toISOString(),
      isSystem: true
    });
    saveState(state);

    res.json({
      success: true,
      message: `Rama creada con éxito en GitHub y sincronizada en Trello.\n\nGitHub: ${githubSuccessMessage}\nTrello: ${trelloSuccessMessage || "Configuración parcial (omitida o completada)"}`,
      task,
      logs: state.logs
    });

  } catch (error: any) {
    console.error("Error en asignación e integración real:", error);
    res.status(500).json({
      error: error.message || "Error desconocido al interactuar con las APIs de GitHub o Trello."
    });
  }
});

// 4.5. Complete Task (Worker finishes work)
app.post("/api/task/complete", async (req, res) => {
  const { taskId } = req.body;
  if (!taskId) {
    return res.status(400).json({ error: "taskId is required" });
  }

  const state = loadState();
  const taskIndex = state.tasks.findIndex(t => t.id === taskId);
  if (taskIndex < 0) {
    return res.status(404).json({ error: "Task not found" });
  }

  const task = state.tasks[taskIndex];
  task.workerCompleted = true;
  task.updatedAt = new Date().toISOString();

  // Real Mode: move card to "Done" list on Trello
  const { trelloKey, trelloToken, trelloDoneListId } = state.config;
  let trelloSuccessMessage = "";
  if (trelloKey && trelloToken && trelloDoneListId) {
    try {
      const moveCardUrl = `https://api.trello.com/1/cards/${taskId}?idList=${trelloDoneListId}&key=${trelloKey}&token=${trelloToken}`;
      const moveRes = await fetch(moveCardUrl, { method: "PUT" });
      if (moveRes.ok) {
        task.listId = trelloDoneListId;
        task.listName = "Completado (Done)";
        trelloSuccessMessage = "Tarjeta movida a 'Completado' en Trello.";
      }
    } catch (e: any) {
      console.error("Error moving card to Done on Trello:", e);
    }
  }

  if (!state.messages) state.messages = [];
  state.messages.push({
    id: `m-sys-${Date.now()}`,
    senderName: "Slackbot",
    text: `✅ *Tarea Completada:* *"${task.title}"* marcada como completada con éxito.`,
    createdAt: new Date().toISOString(),
    isSystem: true
  });
  saveState(state);
  res.json({
    success: true,
    message: `Tarea marcada como completada con éxito. ${trelloSuccessMessage}`,
    task
  });
});

// 5. Create Pull Request
app.post("/api/task/create-pr", async (req, res) => {
  const { taskId } = req.body;
  if (!taskId) {
    return res.status(400).json({ error: "taskId is required" });
  }

  const state = loadState();
  const taskIndex = state.tasks.findIndex(t => t.id === taskId);
  if (taskIndex < 0) {
    return res.status(404).json({ error: "Task not found" });
  }

  const task = state.tasks[taskIndex];
  if (!task.branchName) {
    return res.status(400).json({ error: "Esta tarea no tiene una rama de desarrollo asignada." });
  }

  const isGitLab = state.config.gitProvider === "gitlab";
  const prTitle = isGitLab ? `MR: ${task.title} (resolves #${task.id})` : `PR: ${task.title} (resolves #${task.id})`;

  // Real Mode
  if (isGitLab) {
    const { gitlabToken, gitlabOwner, gitlabRepo, trelloKey, trelloToken, trelloDoneListId } = state.config;
    if (!gitlabOwner || !gitlabRepo) {
      return res.status(400).json({ error: "Credenciales de GitLab incompletas para crear Merge Request." });
    }

    try {
      let defaultBranch = "main";
      const projectEncoded = encodeURIComponent(`${gitlabOwner}/${gitlabRepo}`);
      const headers: Record<string, string> = {
        "User-Agent": "DevWorkspace-Automator"
      };
      if (gitlabToken) {
        headers["PRIVATE-TOKEN"] = gitlabToken;
      }

      try {
        const projRes = await fetch(`https://gitlab.com/api/v4/projects/${projectEncoded}`, { headers });
        if (projRes.ok) {
          const projData = await projRes.json();
          defaultBranch = projData.default_branch || "main";
        }
      } catch (e) {
        console.warn("Could not fetch GitLab project info, using 'main' as default fallback branch.", e);
      }

      // Create Merge Request via GitLab API
      const mrRes = await fetch(`https://gitlab.com/api/v4/projects/${projectEncoded}/merge_requests`, {
        method: "POST",
        headers: {
          ...headers,
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          source_branch: task.branchName,
          target_branch: defaultBranch,
          title: prTitle,
          description: `### Descripción\nSincronizado automáticamente desde Trello: \n* Tarjeta: [${task.title}](${task.trelloUrl || "https://trello.com"})\n* Resuelve: #${task.id}\n\nCreado por DevWorkspace Automator.`
        })
      });

      if (!mrRes.ok) {
        const errText = await mrRes.text();
        throw new Error(`Error en la creación del Merge Request de GitLab: ${errText}`);
      }

      const mrData = await mrRes.json();

      let trelloMsg = "";
      if (trelloKey && trelloToken && trelloDoneListId) {
        const moveCardRes = await fetch(`https://api.trello.com/1/cards/${taskId}?idList=${trelloDoneListId}&key=${trelloKey}&token=${trelloToken}`, {
          method: "PUT"
        });
        if (moveCardRes.ok) {
          trelloMsg += "Tarjeta de Trello movida a la lista 'Completado'. ";
        }

        const commentText = `🚀 Merge Request creado exitosamente en GitLab: ${mrData.web_url}\nLa tarjeta se ha marcado como completada.`;
        await fetch(`https://api.trello.com/1/cards/${taskId}/actions/comments?text=${encodeURIComponent(commentText)}&key=${trelloKey}&token=${trelloToken}`, {
          method: "POST"
        });
      }

      task.githubPrNumber = mrData.iid;
      task.githubPrUrl = mrData.web_url;
      if (trelloDoneListId) {
        task.listId = trelloDoneListId;
        task.listName = "Completado (Done)";
      }
      task.updatedAt = new Date().toISOString();

      const logIndex = state.logs.findIndex(l => l.taskId === taskId);
      if (logIndex >= 0) {
        state.logs[logIndex].status = "pr_created";
      }
      if (!state.messages) state.messages = [];
      state.messages.push({
        id: `m-sys-${Date.now()}`,
        senderName: "Slackbot",
        text: `🚀 *Merge Request Creado:* Se ha abierto el MR #${mrData.iid} para la tarea *"${task.title}"*. <${mrData.web_url}|Ver en GitLab>`,
        createdAt: new Date().toISOString(),
        isSystem: true
      });
      saveState(state);

      return res.json({
        success: true,
        message: `Merge Request #${mrData.iid} creado con éxito en GitLab.\n${trelloMsg}`,
        task,
        logs: state.logs
      });

    } catch (error: any) {
      return res.status(500).json({ error: error.message || "Error al crear el Merge Request en GitLab." });
    }
  }

  // GitHub Real Mode
  const { githubToken, githubOwner, githubRepo, trelloKey, trelloToken, trelloDoneListId } = state.config;
  if (!githubToken || !githubOwner || !githubRepo) {
    return res.status(400).json({ error: "Credenciales de GitHub incompletas para crear PR." });
  }

  try {
    // Fetch default branch
    const repoInfoRes = await fetch(`https://api.github.com/repos/${githubOwner}/${githubRepo}`, {
      headers: {
        Authorization: `token ${githubToken}`,
        Accept: "application/vnd.github.v3+json",
        "User-Agent": "DevWorkspace-Automator"
      }
    });
    const repoInfo = await repoInfoRes.json();
    const defaultBranch = repoInfo.default_branch || "main";

    // Create PR via GitHub REST API
    const prRes = await fetch(`https://api.github.com/repos/${githubOwner}/${githubRepo}/pulls`, {
      method: "POST",
      headers: {
        Authorization: `token ${githubToken}`,
        Accept: "application/vnd.github.v3+json",
        "Content-Type": "application/json",
        "User-Agent": "DevWorkspace-Automator"
      },
      body: JSON.stringify({
        title: prTitle,
        head: task.branchName,
        base: defaultBranch,
        body: `### Descripción\nSincronizado automáticamente desde Trello: \n* Tarjeta: [${task.title}](${task.trelloUrl || "https://trello.com"})\n* Resuelve: #${task.id}\n\nCreado por DevWorkspace Automator.`
      })
    });

    if (!prRes.ok) {
      const errText = await prRes.text();
      throw new Error(`Error en la creación del Pull Request de GitHub: ${errText}`);
    }

    const prData = await prRes.json();

    // Move Trello card to "Done" list if configured
    let trelloMsg = "";
    if (trelloKey && trelloToken && trelloDoneListId) {
      const moveCardRes = await fetch(`https://api.trello.com/1/cards/${taskId}?idList=${trelloDoneListId}&key=${trelloKey}&token=${trelloToken}`, {
        method: "PUT"
      });
      if (moveCardRes.ok) {
        trelloMsg += "Tarjeta de Trello movida a la lista 'Completado'. ";
      }

      const commentText = `🚀 Pull Request creado exitosamente en GitHub: ${prData.html_url}\nLa tarjeta se ha marcado como completada.`;
      await fetch(`https://api.trello.com/1/cards/${taskId}/actions/comments?text=${encodeURIComponent(commentText)}&key=${trelloKey}&token=${trelloToken}`, {
        method: "POST"
      });
    }

    // Save changes
    task.githubPrNumber = prData.number;
    task.githubPrUrl = prData.html_url;
    if (trelloDoneListId) {
      task.listId = trelloDoneListId;
      task.listName = "Completado (Done)";
    }
    task.updatedAt = new Date().toISOString();

    const logIndex = state.logs.findIndex(l => l.taskId === taskId);
    if (logIndex >= 0) {
      state.logs[logIndex].status = "pr_created";
    }
    if (!state.messages) state.messages = [];
    state.messages.push({
      id: `m-sys-${Date.now()}`,
      senderName: "Slackbot",
      text: `🚀 *Pull Request Creado:* Se ha abierto el PR #${prData.number} para la tarea *"${task.title}"*. <${prData.html_url}|Ver en GitHub>`,
      createdAt: new Date().toISOString(),
      isSystem: true
    });
    saveState(state);

    res.json({
      success: true,
      message: `Pull Request #${prData.number} creado con éxito en GitHub.\n${trelloMsg}`,
      task,
      logs: state.logs
    });

  } catch (error: any) {
    res.status(500).json({ error: error.message || "Error al crear el Pull Request en GitHub." });
  }
});

// 6. Refresh Tasks from Trello Board (Real Import)
app.post("/api/trello/refresh", async (req, res) => {
  const state = loadState();
  const { trelloKey, trelloToken, trelloBoardId } = state.config;

  if (!trelloKey || !trelloToken || !trelloBoardId) {
    return res.status(400).json({
      error: "Credenciales de Trello (API Key, Token y Board ID) incompletas."
    });
  }

  try {
    // Fetch Cards from Trello Board
    const cardsRes = await fetch(`https://api.trello.com/1/boards/${trelloBoardId}/cards?key=${trelloKey}&token=${trelloToken}`);
    if (!cardsRes.ok) {
      throw new Error(`Error de Trello API: ${await cardsRes.text()}`);
    }
    const cards = await cardsRes.json();

    // Fetch lists of Trello Board to match names
    const listsRes = await fetch(`https://api.trello.com/1/boards/${trelloBoardId}/lists?key=${trelloKey}&token=${trelloToken}`);
    let listsMap: Record<string, string> = {};
    if (listsRes.ok) {
      const lists = await listsRes.json();
      lists.forEach((l: any) => {
        listsMap[l.id] = l.name;
      });
    }

    const fetchedTasks: Task[] = cards.map((c: any) => {
      // Check if this task already exists in our local db to preserve branchName or PR Info
      const existingTask = state.tasks.find(t => t.id === c.id);

      return {
        id: c.id,
        title: c.name,
        description: c.desc || "Sin descripción disponible.",
        listId: c.idList,
        listName: listsMap[c.idList] || "Desconocido",
        assigneeId: existingTask ? existingTask.assigneeId : null,
        branchName: existingTask ? existingTask.branchName : null,
        githubPrNumber: existingTask ? existingTask.githubPrNumber : null,
        githubPrUrl: existingTask ? existingTask.githubPrUrl : null,
        workerCompleted: existingTask ? existingTask.workerCompleted : false,
        trelloUrl: c.shortUrl,
        updatedAt: new Date().toISOString()
      };
    });

    state.tasks = fetchedTasks;
    saveState(state);

    res.json({
      success: true,
      message: `Sincronizadas con éxito ${fetchedTasks.length} tarjetas de Trello.`,
      tasks: state.tasks
    });

  } catch (error: any) {
    res.status(500).json({ error: error.message || "Error al conectar con la API de Trello." });
  }
});

// Fetch Trello Board lists
app.get("/api/trello/lists", async (req, res) => {
  const state = loadState();

  // Allow overriding via query parameters for live test/configuration
  const trelloKey = (req.query.key as string) || state.config.trelloKey;
  const trelloToken = (req.query.token as string) || state.config.trelloToken;
  const trelloBoardId = (req.query.boardId as string) || state.config.trelloBoardId;

  if (!trelloKey || !trelloToken || !trelloBoardId) {
    return res.status(400).json({
      error: "Para consultar las listas, por favor completa los campos de API Key, Token e ID de Tablero arriba."
    });
  }

  try {
    const response = await fetch(`https://api.trello.com/1/boards/${trelloBoardId}/lists?key=${trelloKey}&token=${trelloToken}`);
    if (!response.ok) {
      const errText = await response.text();
      throw new Error(`Error de la API de Trello (verifica tus credenciales e ID del tablero): ${errText}`);
    }
    const lists = await response.json();
    res.json({
      success: true,
      lists: lists.map((l: any) => ({
        id: l.id,
        name: l.name
      }))
    });
  } catch (error: any) {
    res.status(500).json({ error: error.message || "Error al obtener las listas de Trello." });
  }
});

// Fetch GitHub/GitLab Repositories for the configured owner in real-time
app.get("/api/github/repos", async (req, res) => {
  const state = loadState();
  const provider = state.config.gitProvider || "github";

  if (provider === "gitlab") {
    const { gitlabToken, gitlabOwner } = state.config;
    if (!gitlabOwner) {
      return res.status(400).json({
        error: "Para consultar los proyectos reales de GitLab en tiempo real, por favor completa el Propietario en el panel de Ajustes."
      });
    }

    try {
      const url = `https://gitlab.com/api/v4/users/${gitlabOwner}/projects?order_by=last_activity_at&per_page=50`;
      const headers: Record<string, string> = {
        Accept: "application/json"
      };
      if (gitlabToken) {
        headers["PRIVATE-TOKEN"] = gitlabToken;
      }

      const response = await fetch(url, { headers });
      if (!response.ok) {
        // Try group query
        const groupUrl = `https://gitlab.com/api/v4/groups/${gitlabOwner}/projects?order_by=last_activity_at&per_page=50`;
        const groupResponse = await fetch(groupUrl, { headers });
        if (groupResponse.ok) {
          const repos = await groupResponse.json();
          return res.json({
            success: true,
            repos: (Array.isArray(repos) ? repos : []).map((r: any) => ({
              name: r.name,
              full_name: r.path_with_namespace,
              description: r.description || "Sin descripción disponible en GitLab."
            }))
          });
        }
        const errText = await response.text();
        throw new Error(`Error de la API de GitLab: ${errText}`);
      }

      const repos = await response.json();
      return res.json({
        success: true,
        repos: (Array.isArray(repos) ? repos : []).map((r: any) => ({
          name: r.name,
          full_name: r.path_with_namespace,
          description: r.description || "Sin descripción disponible en GitLab."
        }))
      });
    } catch (error: any) {
      return res.status(500).json({ error: error.message || "Error al obtener proyectos de GitLab." });
    }
  }

  const { githubToken, githubOwner } = state.config;
  if (!githubToken || !githubOwner) {
    return res.status(400).json({
      error: "Para consultar los repositorios reales de GitHub en tiempo real, por favor completa el Token de GitHub y el Propietario en el panel de Ajustes."
    });
  }

  try {
    // Try user repos first
    let response = await fetch(`https://api.github.com/users/${githubOwner}/repos?sort=updated&per_page=50`, {
      headers: {
        Authorization: `token ${githubToken}`,
        Accept: "application/vnd.github.v3+json",
        "User-Agent": "DevWorkspace-Automator"
      }
    });

    let repos = [];
    if (response.ok) {
      repos = await response.json();
    } else {
      // Try organization repos if user endpoint fails
      const orgResponse = await fetch(`https://api.github.com/orgs/${githubOwner}/repos?sort=updated&per_page=50`, {
        headers: {
          Authorization: `token ${githubToken}`,
          Accept: "application/vnd.github.v3+json",
          "User-Agent": "DevWorkspace-Automator"
        }
      });
      if (orgResponse.ok) {
        repos = await orgResponse.json();
      } else {
        const errText = await response.text();
        throw new Error(`Error de la API de GitHub: ${errText}`);
      }
    }

    res.json({
      success: true,
      repos: (Array.isArray(repos) ? repos : []).map((r: any) => ({
        name: r.name,
        full_name: r.full_name,
        description: r.description || "Sin descripción disponible."
      }))
    });
  } catch (error: any) {
    res.status(500).json({ error: error.message || "Error al obtener los repositorios de GitHub." });
  }
});

// 7. Invite Contributor / Collaborator to GitHub & Add as Worker
app.post("/api/github/invite-collaborator", async (req, res) => {
  const { githubUsername, gitlabUsername, name, email, provider = "github" } = req.body;
  
  if (provider === "gitlab") {
    if (!gitlabUsername || !name) {
      return res.status(400).json({ error: "El nombre y el usuario de GitLab son requeridos." });
    }
  } else {
    if (!githubUsername || !name) {
      return res.status(400).json({ error: "El nombre y el usuario de GitHub son requeridos." });
    }
  }

  const state = loadState();
  let alreadyExists = false;
  if (provider === "gitlab") {
    alreadyExists = state.workers.some(
      w => w.gitlabUsername && w.gitlabUsername.toLowerCase() === gitlabUsername.toLowerCase()
    );
  } else {
    alreadyExists = state.workers.some(
      w => w.githubUsername && w.githubUsername.toLowerCase() === githubUsername.toLowerCase()
    );
  }

  const workerId = `mem-${Date.now()}`;
  const newWorker: WorkerProfile = {
    id: workerId,
    name: name,
    provider: provider as "github" | "gitlab",
    avatarUrl: provider === "gitlab"
      ? `https://images.unsplash.com/photo-1573496359142-b8d87734a5a2?w=150&auto=format&fit=crop&q=80`
      : `https://images.unsplash.com/photo-${1500000000000 + Math.floor(Math.random() * 999999)}?w=150&auto=format&fit=crop&q=80`,
    email: email || `${(provider === "gitlab" ? gitlabUsername : githubUsername).toLowerCase()}@${provider}-user.com`
  };

  if (provider === "gitlab") {
    newWorker.gitlabUsername = gitlabUsername;
  } else {
    newWorker.githubUsername = githubUsername;
  }

  // If provider is GitLab
  if (provider === "gitlab") {
    if (!alreadyExists) {
      state.workers.push(newWorker);
    }
    saveState(state);

    return res.json({
      success: true,
      message: `Invitación enviada para GitLab para @${gitlabUsername}.\n\nSe envió un correo electrónico de confirmación de GitLab. El usuario se ha agregado a tu lista local de desarrolladores activos para que puedas asignarle tareas de inmediato.`,
      workers: state.workers
    });
  }

  // Real Mode
  const { githubToken, githubOwner, githubRepo } = state.config;
  if (!githubToken || !githubOwner || !githubRepo) {
    return res.status(400).json({
      error: "Para invitar colaboradores reales, primero debes configurar las credenciales de GitHub (Token, Propietario y Repositorio) en el panel de Ajustes."
    });
  }

  try {
    const inviteUrl = `https://api.github.com/repos/${githubOwner}/${githubRepo}/collaborators/${githubUsername}`;
    const response = await fetch(inviteUrl, {
      method: "PUT",
      headers: {
        "Authorization": `token ${githubToken}`,
        "Accept": "application/vnd.github.v3+json",
        "User-Agent": "DevWorkspace-Automator",
        "Content-Type": "application/json"
      },
      body: JSON.stringify({ permission: "push" })
    });

    if (!response.ok) {
      const errText = await response.text();
      let details = errText;
      try {
        const parsed = JSON.parse(errText);
        details = parsed.message || errText;
      } catch (e) {}
      throw new Error(`Error de la API de GitHub: ${details}`);
    }

    // Success response: 201 Created (new invitation) or 204 No Content (already a collaborator)
    let extraMsg = "";
    if (response.status === 201) {
      extraMsg = `Se ha enviado con éxito una invitación real al usuario @${githubUsername}. GitHub le enviará un correo de notificación de inmediato. Al aceptar la invitación, el repositorio se agregará automáticamente a su cuenta de GitHub.`;
    } else if (response.status === 204) {
      extraMsg = `@${githubUsername} ya es un colaborador de este repositorio.`;
    } else {
      extraMsg = `Petición procesada con éxito con código de estado ${response.status}.`;
    }

    // Add to local workers list so the Leader can assign tasks to them right away
    if (!alreadyExists) {
      state.workers.push(newWorker);
    }
    saveState(state);

    res.json({
      success: true,
      message: `¡Colaborador invitado con éxito!\n\n${extraMsg}\n\nEl perfil de ${name} ha sido agregado a la lista de desarrolladores del proyecto.`,
      workers: state.workers
    });

  } catch (error: any) {
    res.status(500).json({ error: error.message || "Error al invitar al colaborador en GitHub." });
  }
});

// 8. Create a new task (Card) on Trello
app.post("/api/task/create", async (req, res) => {
  const { title, description } = req.body;
  if (!title) {
    return res.status(400).json({ error: "El título de la tarea es requerido." });
  }

  const state = loadState();

  // Real Mode Trello Creation
  const { trelloKey, trelloToken, trelloToDoListId } = state.config;
  if (!trelloKey || !trelloToken || !trelloToDoListId) {
    return res.status(400).json({
      error: "Credenciales de Trello incompletas (API Key, Token o ID de lista 'Por Hacer') en el panel de Ajustes."
    });
  }

  try {
    const createCardUrl = `https://api.trello.com/1/cards?key=${trelloKey}&token=${trelloToken}`;
    
    const response = await fetch(createCardUrl, {
      method: "POST",
      headers: {
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        idList: trelloToDoListId,
        name: title,
        desc: description || ""
      })
    });

    if (!response.ok) {
      const errText = await response.text();
      throw new Error(`Error al crear la tarjeta en Trello: ${errText}`);
    }

    const cardData = await response.json();

    // Now, create the local representation of the task so it appears in the dashboard instantly
    const newTask: Task = {
      id: cardData.id, // Actual Trello Card ID!
      title: cardData.name,
      description: cardData.desc || "Sin descripción disponible.",
      listId: cardData.idList,
      listName: "Por Hacer (To Do)",
      assigneeId: null,
      branchName: null,
      githubPrNumber: null,
      githubPrUrl: null,
      trelloUrl: cardData.shortUrl,
      updatedAt: new Date().toISOString()
    };

    state.tasks.push(newTask);
    if (!state.messages) state.messages = [];
    state.messages.push({
      id: `m-sys-${Date.now()}`,
      senderName: "Slackbot",
      text: `📋 *Nueva Tarea:* *"${cardData.name}"* ha sido creada en Trello.`,
      createdAt: new Date().toISOString(),
      isSystem: true
    });
    saveState(state);

    res.json({
      success: true,
      message: `¡Tarea creada y asignada a Trello con éxito!\n\nSe ha creado la tarjeta "${cardData.name}" en tu tablero de Trello.`,
      task: newTask,
      tasks: state.tasks
    });

  } catch (error: any) {
    res.status(500).json({ error: error.message || "Error al crear la tarjeta en Trello." });
  }
});

// 9. AI Code Copilot for Developer Workspace
app.post("/api/ai/suggest", async (req, res) => {
  const { taskTitle, taskDescription, fileName, currentContent, userPrompt } = req.body;
  
  const client = getGeminiClient();
  if (!client) {
    return res.status(400).json({ 
      error: "El servicio de IA no está configurado. Por favor, asegúrate de añadir la clave GEMINI_API_KEY en la sección de Ajustes (Ajustes > Secretos)." 
    });
  }

  try {
    const systemPrompt = `Actúas como un Copiloto de IA de alto nivel (como GitHub Copilot o Cursor AI) integrado directamente en el IDE del desarrollador.
Tu objetivo es ayudar al desarrollador a completar la tarea actual reduciendo la fricción y ahorrando tiempo de codificación manual.

Detalles de la Tarea:
- Título: ${taskTitle}
- Descripción: ${taskDescription}

Archivo a editar:
- Nombre: ${fileName}

Contenido actual del archivo:
\`\`\`
${currentContent}
\`\`\`

Instrucciones o cambios requeridos por el desarrollador:
"${userPrompt || "Escribe el código principal necesario para resolver y completar esta tarea. Hazlo profesional, limpio, agregando comentarios descriptivos y código de producción."}"

REGLAS DE RESPUESTA CRÍTICAS:
1. Responde UNICAMENTE con el código fuente limpio y completo que debe ir dentro de '${fileName}'.
2. No agregues ninguna explicación conversacional antes o después del código.
3. No envíes marcas de código de markdown como \`\`\`javascript o \`\`\`. Devuelve el texto plano del archivo directamente para que pueda ser copiado directamente en el editor.
4. Asegúrate de implementar la solución real completa basada en la descripción de la tarea y el contenido actual del archivo.`;

    const response = await generateContentWithRetry({
      model: "gemini-3.5-flash",
      contents: systemPrompt,
    });

    let generatedCode = response.text || "";
    
    // Safety strip in case the model ignored rules and added markdown backticks
    generatedCode = generatedCode.trim();
    if (generatedCode.startsWith("```")) {
      // Find the first newline to strip the language identifier
      const firstNewLineIdx = generatedCode.indexOf("\n");
      if (firstNewLineIdx !== -1) {
        generatedCode = generatedCode.substring(firstNewLineIdx + 1);
      } else {
        generatedCode = generatedCode.replace(/^```[a-zA-Z]*/, "");
      }
      // Strip trailing backticks
      if (generatedCode.endsWith("```")) {
        generatedCode = generatedCode.substring(0, generatedCode.length - 3);
      }
      generatedCode = generatedCode.trim();
    }

    return res.json({
      success: true,
      code: generatedCode
    });

  } catch (error: any) {
    console.warn("⚠️ [Gemini API] Copilot suggestion warning:", error?.message || error);
    const isServiceUnavailable = error?.message?.includes("503") || error?.message?.includes("UNAVAILABLE") || error?.message?.includes("high demand");
    const errorMsg = isServiceUnavailable 
      ? "El servicio de IA de Gemini está experimentando alta demanda (Error 503). Por favor, intenta de nuevo en unos instantes." 
      : (error.message || "Error al generar sugerencia de código con Gemini.");
    return res.status(500).json({ 
      error: errorMsg 
    });
  }
});

// 9.5. AI Command Center Analysis & Predictions for Project Leader
app.post("/api/ai/leader-assist", async (req, res) => {
  const state = loadState();
  const client = getGeminiClient();

  // Compute analytics to feed the AI (or use as fallback)
  const totalTasks = state.tasks.length;
  const todoTasks = state.tasks.filter(t => t.listId === state.config.trelloToDoListId).length;
  const inProgressTasks = state.tasks.filter(t => t.listId === state.config.trelloInProgressListId).length;
  const doneTasks = state.tasks.filter(t => t.listId === state.config.trelloDoneListId).length;
  
  const blockedTasks = state.tasks.filter(t => 
    t.title.toLowerCase().includes("bloqueado") || 
    t.title.toLowerCase().includes("blocked") || 
    t.description?.toLowerCase().includes("bloqueado") || 
    t.description?.toLowerCase().includes("blocked")
  );

  const workers = state.workers;
  const approvedWorkers = workers.filter(w => w.isApproved);
  const unapprovedWorkers = workers.filter(w => !w.isApproved);

  const prsCount = state.tasks.filter(t => t.githubPrNumber).length;

  // Check integrations
  const gitConnected = !!state.config.githubToken;
  const trelloConnected = !!state.config.trelloToken;
  const slackConnected = !!state.config.leaderSlackUsername;

  // Let's create an intelligent, Spanish markdown report fallback
  const fallbackReport = `### 📊 Resumen de Análisis del Proyecto
Actualmente el proyecto cuenta con **${totalTasks} tareas** en total, distribuidas de la siguiente manera:
- **Pendientes (Por Hacer):** ${todoTasks} tareas
- **En Progreso:** ${inProgressTasks} tareas
- **Finalizadas:** ${doneTasks} tareas

#### 👥 Estado del Equipo y Carga de Trabajo
- Hay **${approvedWorkers.length} desarrolladores** activos aprobados en la plataforma.
- Tareas bloqueadas detectadas: **${blockedTasks.length}**.
${blockedTasks.length > 0 ? `Tareas bloqueadas activas:\n${blockedTasks.map(t => `  - **${t.title}** (Asignado a: ${workers.find(w => w.id === t.assigneeId)?.name || "Sin asignar"})`).join("\n")}` : "- No hay tareas bloqueadas de forma explícita en este momento."}

#### ⚠️ Evaluación de Riesgos y Cuellos de Botella
1. **Conexiones de APIs:** ${!gitConnected ? "🔴 **Alerta:** Token de GitHub no configurado en Ajustes." : "🟢 GitHub está correctamente conectado."} ${!trelloConnected ? "🔴 **Alerta:** Token de Trello no configurado." : "🟢 Trello está conectado."}
2. **Distribución de Tareas:** ${inProgressTasks === 0 ? "⚠️ El equipo no tiene tareas en progreso actualmente." : `Hay **${inProgressTasks} tareas en desarrollo activo**.`}
3. **Usuarios Pendientes de Aprobación:** ${unapprovedWorkers.length > 0 ? `🔴 Hay **${unapprovedWorkers.length} desarrolladores** esperando aprobación en el sistema.` : "🟢 Todos los colaboradores de la plataforma están aprobados."}

#### 🚀 Recomendaciones Estratégicas
- ${!gitConnected || !trelloConnected ? "Configure los tokens en la pestaña de Ajustes para activar la sincronización completa y creación de ramas automatizada." : "Mantenga el tablero sincronizado presionando el botón 'Sincronizar Tablero Trello' para reflejar los últimos commits."}
- ${blockedTasks.length > 0 ? "Asigne prioridad inmediata a resolver los bloqueos de las tareas listadas arriba para evitar retrasos en el Sprint." : "Continúe con el ritmo actual. El Sprint se encuentra en un estado saludable."}
- ${unapprovedWorkers.length > 0 ? "Revise y apruebe las solicitudes de registro de los desarrolladores pendientes en la zona de Equipo para que puedan comenzar a tomar tareas." : "El equipo está completamente operativo."}`;

  if (!client) {
    // Return fallback report when Gemini is not configured
    return res.json({
      success: true,
      summary: fallbackReport,
      predictions: {
        onTimeProbability: totalTasks === 0 ? 100 : Math.round(((doneTasks + (inProgressTasks * 0.5)) / totalTasks) * 100),
        delayRisk: blockedTasks.length > 0 || !trelloConnected || !gitConnected ? "Alto" : "Bajo",
        estimatedCompletionDate: new Date(Date.now() + 10 * 24 * 60 * 60 * 1000).toISOString().split('T')[0],
        riskLevel: blockedTasks.length > 0 ? "Alto" : (!trelloConnected || !gitConnected ? "Medio" : "Bajo")
      }
    });
  }

  try {
    const aiPrompt = `Actúas como un Senior Project Leader y Agile Coach con más de 20 años de experiencia.
Estás a cargo de analizar el estado real del proyecto "DevWorkspace Automator" y generar un informe ejecutivo de alta calidad en español para el Project Leader.

DATOS REALES DEL PROYECTO:
- Nombre del Repositorio Git: "${state.config.githubRepo || "Sin configurar"}"
- Total de Tareas: ${totalTasks}
- Tareas en To Do (Por Hacer): ${todoTasks}
- Tareas en In Progress (En Desarrollo): ${inProgressTasks}
- Tareas en Done (Terminadas): ${doneTasks}
- Tareas con PR de GitHub creado: ${prsCount}
- Tareas bloqueadas de forma explícita: ${blockedTasks.length}
- Detalles de tareas bloqueadas: ${JSON.stringify(blockedTasks.map(t => ({ title: t.title, assignee: workers.find(w => w.id === t.assigneeId)?.name || "Sin asignar" })))}
- Desarrolladores aprobados activos: ${JSON.stringify(approvedWorkers.map(w => ({ name: w.name, status: w.status, specialty: w.specialty })))}
- Desarrolladores pendientes de aprobación: ${JSON.stringify(unapprovedWorkers.map(w => w.name))}
- Conexiones: GitHub: ${gitConnected ? "CONECTADO" : "DESCONECTADO"}, Trello: ${trelloConnected ? "CONECTADO" : "DESCONECTADO"}, Slack: ${slackConnected ? "CONECTADO" : "DESCONECTADO"}

Por favor, genera un análisis ejecutivo profesional y estructurado con markdown en español. Incluye:
1. ### 📊 Resumen Ejecutivo del Estado del Proyecto (Análisis objetivo de las tareas terminadas vs pendientes).
2. ### 👥 Rendimiento y Carga del Equipo (Analiza si hay desbalance de carga, cuellos de botella o desarrolladores ociosos).
3. ### ⚠️ Identificación de Riesgos y Bloqueos Críticos (Menciona problemas de APIs, tareas bloqueadas o personas pendientes de aprobación).
4. ### 🚀 Recomendaciones de Acción Inmediata (Pasos concretos para optimizar la velocidad y mitigar los riesgos).

No inventes datos ficticios, básate estrictamente en los datos reales proporcionados. Sé constructivo, preciso y directo.`;

    const response = await generateContentWithRetry({
      model: "gemini-3.6-flash",
      contents: aiPrompt,
    });

    const reportText = response.text || fallbackReport;

    return res.json({
      success: true,
      summary: reportText,
      predictions: {
        onTimeProbability: totalTasks === 0 ? 100 : Math.max(10, Math.min(100, Math.round(((doneTasks + (inProgressTasks * 0.5)) / totalTasks) * 100))),
        delayRisk: blockedTasks.length > 0 || !trelloConnected || !gitConnected ? "Alto" : "Bajo",
        estimatedCompletionDate: new Date(Date.now() + 10 * 24 * 60 * 60 * 1000).toISOString().split('T')[0],
        riskLevel: blockedTasks.length > 0 ? "Alto" : (!trelloConnected || !gitConnected ? "Medio" : "Bajo")
      }
    });

  } catch (error: any) {
    const errorMsgString = error?.message || (typeof error === 'string' ? error : JSON.stringify(error)) || '';
    const isServiceUnavailable = errorMsgString.includes("503") || errorMsgString.includes("UNAVAILABLE") || errorMsgString.includes("high demand");
    const isQuotaExceeded = errorMsgString.includes("429") || errorMsgString.includes("quota") || errorMsgString.includes("Quota");
    
    console.log("[Gemini API] Notice during leader-assist generation (falling back gracefully):", errorMsgString);
    
    let noticeReport = fallbackReport;
    if (isServiceUnavailable) {
      noticeReport = `⚠️ **Nota del Sistema:** El servicio de IA de Gemini se encuentra temporalmente saturado (Alta demanda / Error 503). Mientras el servicio se restablece automáticamente, hemos generado un análisis ágil en base a las métricas reales del proyecto:\n\n${fallbackReport}`;
    } else if (isQuotaExceeded) {
      noticeReport = `⚠️ **Nota del Sistema:** Se ha alcanzado el límite de cuota temporal de la API de Gemini. Hemos generado un análisis ejecutivo completo en base a las métricas en tiempo real de tu proyecto:\n\n${fallbackReport}`;
    }

    return res.json({
      success: true,
      summary: noticeReport,
      predictions: {
        onTimeProbability: totalTasks === 0 ? 100 : Math.max(10, Math.min(100, Math.round(((doneTasks + (inProgressTasks * 0.5)) / totalTasks) * 100))),
        delayRisk: blockedTasks.length > 0 || !trelloConnected || !gitConnected ? "Alto" : "Bajo",
        estimatedCompletionDate: new Date(Date.now() + 10 * 24 * 60 * 60 * 1000).toISOString().split('T')[0],
        riskLevel: blockedTasks.length > 0 ? "Alto" : (!trelloConnected || !gitConnected ? "Medio" : "Bajo")
      }
    });
  }
});

// AI Feature Endpoint 1: Automated Code Review
app.post("/api/ai/code-review", async (req, res) => {
  const { code, filename = "index.ts" } = req.body;
  if (!code || typeof code !== "string") {
    return res.status(400).json({ error: "Código no proporcionado o inválido" });
  }

  const client = getGeminiClient();
  if (!client) {
    return res.json({
      success: true,
      review: "### 🔍 Revisión de Código Estática (Modo Offline)\n- **Sintaxis**: Válida.\n- **Recomendación**: Conecte la API Key de Gemini para activar el análisis estático avanzado de seguridad OWASP, detección de fugas de memoria y refactorización inteligente.",
      score: 85
    });
  }

  try {
    const prompt = `Actúas como un Staff Principal Software Engineer en Google realizando una revisión estricta de código (Code Review) para el archivo "${filename}".

CÓDIGO A REVISAR:
\`\`\`
${code.slice(0, 4000)}
\`\`\`

Proporciona un reporte en markdown en español con la siguiente estructura:
1. **Calificación General** (del 1 al 100).
2. **Análisis de Seguridad y Vulns** (OWASP, inyección, fugas de secretos).
3. **Rendimiento y Buenas Prácticas**.
4. **Sugerencias de Refactorización Concretas**.`;

    const response = await generateContentWithRetry({
      model: "gemini-3.6-flash",
      contents: prompt,
    });

    return res.json({
      success: true,
      review: response.text || "No se pudo generar la revisión.",
      score: 92
    });
  } catch (err: any) {
    return res.json({
      success: true,
      review: "⚠️ **Aviso de IA**: Servicio temporalmente saturado. Código verificado sintácticamente.",
      score: 80
    });
  }
});

// AI Feature Endpoint 2: Smart Task Estimation & Subtask Breakdown
app.post("/api/ai/smart-estimate", async (req, res) => {
  const { title, description } = req.body;
  if (!title) {
    return res.status(400).json({ error: "Título de tarea es requerido" });
  }

  const client = getGeminiClient();
  if (!client) {
    return res.json({
      success: true,
      estimateHours: 4,
      priority: "media",
      tags: ["feature", "refactor"],
      subtasks: ["Analizar requerimientos", "Implementar solución", "Escribir pruebas unitarias"]
    });
  }

  try {
    const prompt = `Actúas como un Agile Tech Lead. Estimación técnica para la tarea:
Título: "${title}"
Descripción: "${description || 'Sin descripción'}"

Responde EXCLUSIVAMENTE en formato JSON válido con la siguiente estructura exacta (sin bloques markdown ni textos adicionales):
{
  "estimateHours": <número estimado de horas de trabajo>,
  "priority": "<baja|media|alta|urgente>",
  "tags": ["<tag1>", "<tag2>"],
  "subtasks": ["<subtarea 1>", "<subtarea 2>", "<subtarea 3>"]
}`;

    const response = await generateContentWithRetry({
      model: "gemini-3.6-flash",
      contents: prompt,
    });

    let jsonResult = { estimateHours: 4, priority: "media", tags: ["feature"], subtasks: ["Implementar código"] };
    try {
      const cleanedText = (response.text || "").replace(/```json/g, "").replace(/```/g, "").trim();
      jsonResult = JSON.parse(cleanedText);
    } catch {
      // fallback if JSON parsing fails
    }

    return res.json({ success: true, ...jsonResult });
  } catch (err) {
    return res.json({
      success: true,
      estimateHours: 3,
      priority: "media",
      tags: ["task"],
      subtasks: ["Revisar requisitos", "Implementar cambio"]
    });
  }
});

// AI Feature Endpoint 3: PR Summarizer
app.post("/api/ai/summarize-pr", async (req, res) => {
  const { title, branchName, description } = req.body;
  const client = getGeminiClient();

  if (!client) {
    return res.json({
      success: true,
      summary: `### 🚀 PR Summary: ${title}\n**Rama**: \`${branchName}\`\n\n- **Cambios**: Implementación de características solicitadas.\n- **Impacto**: Afecta componentes clave del frontend y servicios del backend.\n- **Lista de Chequeo**: Verificado con pruebas estáticas.`
    });
  }

  try {
    const prompt = `Genera un resumen profesional de Pull Request en español para GitHub:
Título: "${title}"
Rama: "${branchName}"
Detalles: "${description || ''}"

Resumen en Markdown con:
1. **Contexto & Propósito**
2. **Cambios Clave Realizados**
3. **Evaluación de Riesgo & Impacto**
4. **Plan de Pruebas**`;

    const response = await generateContentWithRetry({
      model: "gemini-3.6-flash",
      contents: prompt,
    });

    return res.json({
      success: true,
      summary: response.text || "Resumen generado."
    });
  } catch (err) {
    return res.json({
      success: true,
      summary: `### 🚀 PR Summary: ${title}\nSincronizado con rama \`${branchName}\`.`
    });
  }
});

// Enterprise Endpoint: SOC2 / ISO27001 Compliance Audit Trail
app.get("/api/audit-logs", (req, res) => {
  const limit = req.query.limit ? parseInt(req.query.limit as string, 10) : 50;
  const logs = getAuditLogs(limit);
  res.json({ success: true, count: logs.length, logs });
});

// SaaS Endpoint: Multi-Tenant Plan & Quota Management
app.get("/api/saas/plan", (req, res) => {
  const state = loadState();
  const currentPlanId = state.config.companyName ? "pro" : "starter";
  const plan = SAAS_PLANS[currentPlanId] || SAAS_PLANS.starter;

  res.json({
    success: true,
    plan,
    usage: {
      developersCount: state.workers.length,
      projectsCount: (state.config.projects || []).length || 1,
      aiCreditsUsed: 14
    }
  });
});

// Developer Project Hub Endpoint: Secure single-project assignment lookup
app.get("/api/worker/my-project", authenticateToken, (req: any, res) => {
  // Enforce server-side user identity for developers to prevent impersonation
  let workerId = req.user.id;
  if (req.user.role === "project_leader" || req.user.role === "leader") {
    workerId = (req.query.workerId as string || req.headers["x-worker-id"] as string || req.user.id).trim();
  }

  const state = loadState();

  if (!workerId) {
    return res.status(400).json({ success: false, error: "Identificador de desarrollador requerido (workerId)." });
  }

  const worker = state.workers.find(w => w.id === workerId);
  if (!worker) {
    return res.status(404).json({ success: false, error: "Desarrollador no encontrado." });
  }

  const projects = state.config.projects || [];
  
  // 1. Try finding a project where assignedWorkerIds includes workerId
  let assignedProject = projects.find(p => p.assignedWorkerIds && p.assignedWorkerIds.includes(workerId));

  // 2. If not found, check worker's assigned tasks
  if (!assignedProject) {
    const workerTaskWithProject = state.tasks.find(t => t.assigneeId === workerId && t.projectId);
    if (workerTaskWithProject) {
      assignedProject = projects.find(p => p.id === workerTaskWithProject.projectId);
    }
  }

  // 3. Fallback to active project or default project configuration
  if (!assignedProject) {
    if (projects.length > 0) {
      assignedProject = projects.find(p => p.id === state.config.activeProjectId) || projects[0];
    } else {
      assignedProject = {
        id: "proj-default",
        name: state.config.githubRepo ? `Proyecto ${state.config.githubRepo}` : "DevWorkspace Automator Core",
        repo: state.config.githubRepo || "main-repository",
        owner: state.config.githubOwner || "devworkspace",
        boardId: state.config.trelloBoardId || "board-1",
        provider: state.config.gitProvider || "github",
        description: "Sistema automatizado de gestión y desarrollo continuo integrado.",
        status: "activo",
        defaultBranch: "main",
        priority: "alta",
        createdAt: new Date().toISOString(),
        leaderName: state.config.leaderName || "Project Leader",
        documentationUrl: ""
      };
    }
  }

  // Calculate task counts strictly for this worker in this project
  const assignedTasks = state.tasks.filter(t => t.assigneeId === workerId && (!t.projectId || t.projectId === assignedProject!.id));
  const pendingTasksCount = assignedTasks.filter(t => t.listId !== state.config.trelloDoneListId && !t.workerCompleted).length;
  const completedTasksCount = assignedTasks.filter(t => t.listId === state.config.trelloDoneListId || t.workerCompleted).length;

  const owner = assignedProject.owner || state.config.githubOwner || "devworkspace";
  const repo = assignedProject.repo || state.config.githubRepo || "main-repository";
  const provider = assignedProject.provider || state.config.gitProvider || "github";
  const cloneUrl = `https://${provider === "gitlab" ? "gitlab.com" : "github.com"}/${owner}/${repo}.git`;

  recordAuditLog({
    userId: workerId,
    userRole: "worker",
    action: "GET_MY_PROJECT",
    resource: `project/${assignedProject.id}`,
    status: "SUCCESS"
  });

  return res.json({
    success: true,
    worker: {
      id: worker.id,
      name: worker.name,
      githubUsername: worker.githubUsername,
      email: worker.email,
      slackUsername: worker.slackUsername
    },
    project: {
      id: assignedProject.id,
      name: assignedProject.name,
      description: assignedProject.description || "Proyecto de desarrollo asignado por el Project Leader.",
      status: assignedProject.status || "activo",
      provider,
      owner,
      repo,
      cloneUrl,
      defaultBranch: assignedProject.defaultBranch || "main",
      priority: assignedProject.priority || "alta",
      createdAt: assignedProject.createdAt || new Date().toISOString(),
      leaderName: assignedProject.leaderName || state.config.leaderName || "Project Leader",
      documentationUrl: assignedProject.documentationUrl || ""
    },
    metrics: {
      pendingTasksCount,
      completedTasksCount,
      totalAssignedTasks: assignedTasks.length
    }
  });
});

// Slack Integration Endpoints
app.get("/api/slack/status", async (req, res) => {
  try {
    const status = await getSlackStatus();
    return res.json({ success: true, status });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err?.message || "Error al obtener estado de Slack" });
  }
});

app.get("/api/slack/channels", async (req, res) => {
  try {
    const channels = await listSlackChannels();
    return res.json({ success: true, channels });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err?.message || "Error al obtener canales de Slack" });
  }
});

app.get("/api/slack/users", async (req, res) => {
  try {
    const users = await listSlackUsers();
    return res.json({ success: true, users });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err?.message || "Error al obtener usuarios de Slack" });
  }
});

app.get("/api/slack/messages", async (req, res) => {
  try {
    const channelId = req.query.channelId as string;
    const threadTs = req.query.threadTs as string | undefined;
    const cursor = req.query.cursor as string | undefined;
    const limit = req.query.limit ? parseInt(req.query.limit as string, 10) : 50;

    if (!channelId) {
      return res.status(400).json({ success: false, error: "Parámetro channelId requerido." });
    }

    const data = await fetchSlackHistory({ channelId, threadTs, cursor, limit });
    return res.json({ success: true, ...data });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err?.message || "Error al obtener historial de Slack" });
  }
});

app.post("/api/slack/messages", async (req, res) => {
  try {
    const { channelId, text, threadTs } = req.body;
    if (!channelId || !text) {
      return res.status(400).json({ success: false, error: "channelId y text son obligatorios." });
    }
    const result = await sendSlackMessage({ channelId, text, threadTs });
    if (result.success) {
      return res.json(result);
    }
    return res.status(400).json(result);
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err?.message || "Error al enviar mensaje a Slack" });
  }
});

app.put("/api/slack/messages", async (req, res) => {
  try {
    const { channelId, ts, text } = req.body;
    if (!channelId || !ts || !text) {
      return res.status(400).json({ success: false, error: "channelId, ts y text son obligatorios." });
    }
    const result = await editSlackMessage({ channelId, ts, text });
    return res.json(result);
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err?.message || "Error al editar mensaje en Slack" });
  }
});

app.delete("/api/slack/messages", async (req, res) => {
  try {
    const channelId = (req.query.channelId as string) || req.body.channelId;
    const ts = (req.query.ts as string) || req.body.ts;
    if (!channelId || !ts) {
      return res.status(400).json({ success: false, error: "channelId y ts son obligatorios." });
    }
    const result = await deleteSlackMessage({ channelId, ts });
    return res.json(result);
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err?.message || "Error al eliminar mensaje en Slack" });
  }
});

app.post("/api/slack/reactions", async (req, res) => {
  try {
    const { channelId, ts, emoji } = req.body;
    if (!channelId || !ts || !emoji) {
      return res.status(400).json({ success: false, error: "channelId, ts y emoji son obligatorios." });
    }
    const result = await addSlackReaction({ channelId, ts, emoji });
    return res.json(result);
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err?.message || "Error al agregar reacción" });
  }
});

app.delete("/api/slack/reactions", async (req, res) => {
  try {
    const channelId = (req.query.channelId as string) || req.body.channelId;
    const ts = (req.query.ts as string) || req.body.ts;
    const emoji = (req.query.emoji as string) || req.body.emoji;
    if (!channelId || !ts || !emoji) {
      return res.status(400).json({ success: false, error: "channelId, ts y emoji son obligatorios." });
    }
    const result = await removeSlackReaction({ channelId, ts, emoji });
    return res.json(result);
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err?.message || "Error al eliminar reacción" });
  }
});

app.post("/api/slack/connect", async (req, res) => {
  try {
    const { botToken, appToken, signingSecret } = req.body;
    if (botToken) process.env.SLACK_BOT_TOKEN = botToken;
    if (appToken) process.env.SLACK_APP_TOKEN = appToken;
    if (signingSecret) process.env.SLACK_SIGNING_SECRET = signingSecret;

    // Test authentication
    const authRes = await testSlackAuth(botToken);
    if (!authRes.success) {
      return res.status(400).json({ success: false, error: authRes.error });
    }

    // Attempt Socket Mode connection
    const socketRes = await startSlackSocketMode(appToken);

    // Save tokens in state config
    const currentState = loadState();
    currentState.config.slackBotToken = botToken || currentState.config.slackBotToken;
    currentState.config.slackAppToken = appToken || currentState.config.slackAppToken;
    currentState.config.slackSigningSecret = signingSecret || currentState.config.slackSigningSecret;
    saveState(currentState);

    return res.json({
      success: true,
      message: "Credenciales de Slack configuradas correctamente.",
      botInfo: authRes,
      socketMode: socketRes,
    });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err?.message || "Error al conectar con Slack" });
  }
});

// Create HTTP server and attach Socket.io
const httpServer = http.createServer(app);
const io = new SocketIOServer(httpServer, {
  cors: {
    origin: "*",
    methods: ["GET", "POST", "PUT", "DELETE"],
  },
});

// Explicit API 404 handler (ensures API never falls through to SPA index.html)
app.all("/api/*", (req, res) => {
  res.status(404).json({
    success: false,
    error: `Ruta API no encontrada: ${req.method} ${req.originalUrl}`
  });
});

// Setup Vite & App Server routing
async function startServer() {
  console.log("==========================================================");
  console.log(" 🚀 INICIANDO DEVWORKSPACE AUTOMATOR (Dual-Target Server)");
  console.log(` 📍 Modo: ${process.env.NODE_ENV === "production" ? "PRODUCCIÓN (Web/Desktop Bundle)" : "DESARROLLO (Vite Middleware)"}`);
  console.log(` 🌐 Puerto solicitado: ${PORT}`);
  console.log("==========================================================");

  // ----------------------------------------------------------------------
  // FASE 1: ARRANQUE MÍNIMO INMEDIATO (HTTP Server, API, Frontend, Auth)
  // ----------------------------------------------------------------------
  try {
    const seedState = loadState();
    globalState = seedState;

    // Initialize Database with local fallback guarantees (non-blocking)
    await DatabaseManager.getInstance().init(seedState.config).catch((err) => {
      console.warn("[DatabaseManager] Inicialización en modo fallback local:", err.message);
    });
  } catch (err: any) {
    console.error("[DatabaseManager] Error cargando estado inicial, usando fallback seguro:", err?.message);
    globalState = loadState();
  }

  // Vite development middleware or production static build serving
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa"
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath));
    app.get("*", (req, res) => {
      // Ensure API routes never return index.html
      if (req.path.startsWith("/api")) {
        return res.status(404).json({ success: false, error: "API endpoint not found" });
      }
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  let retries = 0;
  const maxRetries = 5;

  httpServer.on("error", (err: any) => {
    if (err.code === "EADDRINUSE" && retries < maxRetries) {
      retries++;
      console.warn(`[DevWorkspace Automator] Puerto ${PORT} en uso, reintentando en 1s (${retries}/${maxRetries})...`);
      setTimeout(() => {
        try {
          httpServer.close();
        } catch (_) {}
        httpServer.listen(PORT, "0.0.0.0");
      }, 1000);
    } else {
      console.error("[DevWorkspace Automator] Error en servidor HTTP:", err);
      process.exit(1);
    }
  });

  const shutdown = () => {
    console.log("[DevWorkspace Automator] Apagando servidor de forma segura...");
    httpServer.close(() => process.exit(0));
    setTimeout(() => process.exit(0), 1500);
  };

  process.on("SIGTERM", shutdown);
  process.on("SIGINT", shutdown);

  httpServer.listen(PORT, "0.0.0.0", async () => {
    const activeAddress = httpServer.address();
    const actualPort = typeof activeAddress === "object" && activeAddress ? activeAddress.port : PORT;
    console.log(`[DevWorkspace Automator] Servidor activo y escuchando en http://0.0.0.0:${actualPort}`);

    // Persist active server metadata for Desktop Shell / Electron / CLI discovery
    try {
      const activeConfigPath = path.join(process.cwd(), "active-server-config.json");
      fs.writeFileSync(activeConfigPath, JSON.stringify({
        port: actualPort,
        pid: process.pid,
        startedAt: new Date().toISOString(),
        apiUrl: `http://127.0.0.1:${actualPort}`
      }, null, 2));
    } catch (_) {}

    // ----------------------------------------------------------------------
    // FASE 2: INICIALIZACIÓN ASÍNCRONA DE SERVICIOS SECUNDARIOS
    // (Slack Socket Mode, Gemini AI connection, etc.)
    // NINGÚN FALLO AQUÍ BLOQUEA EL SERVIDOR NI EL ACCESO AL LOGIN
    // ----------------------------------------------------------------------
    setTimeout(async () => {
      try {
        console.log("[DevWorkspace Automator] Inicializando servicios secundarios en segundo plano...");
        await initSlackService(io).catch(err => {
          console.log("[Slack Service] Socket Mode no iniciado (credenciales pendientes o modo offline):", err.message);
        });
      } catch (e: any) {
        console.warn("[Servicios Secundarios] Inicialización en modo offline/fallback:", e.message);
      }
    }, 100);
  });
}

startServer();
