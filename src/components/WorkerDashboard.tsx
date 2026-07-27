/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState } from "react";
import { 
  Laptop, 
  GitBranch, 
  Terminal as TerminalIcon, 
  Code2, 
  ExternalLink, 
  Copy, 
  Check, 
  User, 
  Grid,
  FileCode,
  Sparkles,
  GitPullRequest,
  Slack,
  Send,
  X,
  Github,
  Gitlab,
  Settings
} from "lucide-react";
import { motion, AnimatePresence } from "motion/react";
import { Task, WorkerProfile, IdeType, AppConfig, ChatMessage } from "../types";
import WorkspaceSim from "./WorkspaceSim";
import MobileCodeEditor from "./MobileCodeEditor";
import DeveloperProjectHub from "./DeveloperProjectHub";
import { getExtensionsForIde } from "../lib/ideUtils";
import { showSuccessAlert, showErrorAlert, showWarningAlert } from "../lib/sweetalert";

interface WorkerDashboardProps {
  tasks: Task[];
  workers: WorkerProfile[];
  config: AppConfig;
  messages: ChatMessage[];
  onCommitSuccess: (taskId: string) => void;
  loggedInWorkerId?: string;
  onRefreshState: () => Promise<void>;
}

export default function WorkerDashboard({
  tasks,
  workers,
  config,
  messages,
  onCommitSuccess,
  loggedInWorkerId,
  onRefreshState
}: WorkerDashboardProps) {
  const [activeWorkerId, setActiveWorkerId] = useState<string>(loggedInWorkerId || workers[0]?.id || "");

  // Find active worker
  const activeWorker = workers.find(w => w.id === activeWorkerId) || {
    id: "unknown",
    name: "Desarrollador No Identificado",
    githubUsername: "unknown-dev",
    provider: "github" as const
  };

  const [favoriteIde, setFavoriteIde] = useState<IdeType>("vscode");
  const [selectedTaskId, setSelectedTaskId] = useState<string | null>(null);
  const [copiedText, setCopiedText] = useState<string | null>(null);

  // IDE Account Connections state
  const [ideConnections, setIdeConnections] = useState<any>(() => {
    const stored = localStorage.getItem(`ide_conn_${activeWorkerId}`);
    if (stored) {
      try { return JSON.parse(stored); } catch (e) {}
    }
    return {
      vscode: { linked: false, username: "", syncToken: "", email: "" },
      cursor: { linked: false, username: "", apiKey: "", model: "gemini-3.5-flash" },
      webstorm: { linked: false, licenseKey: "", accountEmail: "" },
      terminal: { linked: false, sshKeyName: "", gitEmail: "", gitName: "" }
    };
  });

  // State to manage account configuration UI
  const [showIdeConfig, setShowIdeConfig] = useState<boolean>(false);
  const [editingIde, setEditingIde] = useState<string | null>(null);
  const [configTab, setConfigTab] = useState<"config" | "extensions">("config");

  // Keep state in sync with chosen developer profile
  React.useEffect(() => {
    if (activeWorker.favoriteIde) {
      setFavoriteIde(activeWorker.favoriteIde);
    }
    const stored = localStorage.getItem(`ide_conn_${activeWorkerId}`);
    if (stored) {
      try {
        setIdeConnections(JSON.parse(stored));
      } catch (e) {}
    } else {
      const defaultVsCodeUser = activeWorker.githubUsername || (activeWorker.name ? activeWorker.name.toLowerCase().replace(/[^a-z0-9]/g, "") + "-vscode" : "dev-vscode");
      setIdeConnections({
        vscode: { linked: false, username: "", syncToken: "", email: "" },
        cursor: { linked: false, username: "", apiKey: "", model: "gemini-3.5-flash" },
        webstorm: { linked: false, licenseKey: "", accountEmail: "" },
        terminal: { linked: false, sshKeyName: "", gitEmail: "", gitName: "" }
      });
    }
  }, [activeWorkerId, activeWorker.githubUsername, activeWorker.name, activeWorker.favoriteIde]);

  const handleUpdateIdeConnection = (ide: string, fields: any) => {
    const updated = {
      ...ideConnections,
      [ide]: {
        ...ideConnections[ide],
        ...fields
      }
    };
    setIdeConnections(updated);
    localStorage.setItem(`ide_conn_${activeWorkerId}`, JSON.stringify(updated));
  };


  // Slack binding states
  const [tempSlackUsername, setTempSlackUsername] = useState(activeWorker.slackUsername ? activeWorker.slackUsername.replace(/^@/, "") : "");
  const [isSavingProfile, setIsSavingProfile] = useState(false);
  const [isSavingSlack, setIsSavingSlack] = useState(false);
  const [tempWorkerName, setTempWorkerName] = useState(activeWorker.name);
  const [tempGithubUsername, setTempGithubUsername] = useState(activeWorker.githubUsername || "");

  const handleUpdateWorkerProfile = async () => {
    setIsSavingProfile(true);
    try {
      const updatedWorker = {
        ...activeWorker,
        name: tempWorkerName,
        githubUsername: tempGithubUsername
      };

      const response = await fetch("/api/workers", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(updatedWorker)
      });

      if (response.ok) {
        if (onRefreshState) {
          await onRefreshState();
        }
        showSuccessAlert("¡Perfil Actualizado!", "Los datos del perfil se guardaron correctamente.");
      } else {
        showErrorAlert("Error", "No se pudo actualizar el perfil.");
      }
    } catch (err) {
      console.error("Error updating profile:", err);
    } finally {
      setIsSavingProfile(false);
    }
  };

  // Slack chat states
  const [activeChannel, setActiveChannel] = useState("#general");
  const [slackMessageText, setSlackMessageText] = useState("");
  const [chatSending, setChatSending] = useState(false);
  const chatContainerRef = React.useRef<HTMLDivElement | null>(null);

  // Sync state if loggedInWorkerId changes (e.g. on new login)
  React.useEffect(() => {
    if (loggedInWorkerId) {
      setActiveWorkerId(loggedInWorkerId);
    }
  }, [loggedInWorkerId]);

  // Sync temp slack username if worker changes
  React.useEffect(() => {
    setTempSlackUsername(activeWorker.slackUsername ? activeWorker.slackUsername.replace(/^@/, "") : "");
    setTempWorkerName(activeWorker.name);
    setTempGithubUsername(activeWorker.githubUsername || "");
  }, [activeWorkerId, activeWorker.slackUsername, activeWorker.name, activeWorker.githubUsername]);

  // Scroll to bottom of chat safely without window scrolling
  React.useEffect(() => {
    if (chatContainerRef.current) {
      chatContainerRef.current.scrollTop = chatContainerRef.current.scrollHeight;
    }
  }, [messages, activeChannel]);

  const handleLinkSlack = async () => {
    if (!tempSlackUsername.trim()) return;
    setIsSavingSlack(true);

    const raw = tempSlackUsername.trim();
    const slackRegex = /^[a-zA-Z0-9._-]+$/;
    if (!slackRegex.test(raw)) {
      showWarningAlert("Formato Inválido", "El usuario de Slack solo puede contener letras, números, puntos, guiones y guiones bajos (sin espacios ni caracteres especiales).");
      setIsSavingSlack(false);
      return;
    }

    const formatted = "@" + raw;

    try {
      const updatedWorker = {
        ...activeWorker,
        slackUsername: formatted
      };

      const response = await fetch("/api/workers", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(updatedWorker)
      });

      if (response.ok) {
        if (onRefreshState) {
          await onRefreshState();
        }
        showSuccessAlert("¡Vinculado!", "Tu cuenta de Slack ha sido vinculada correctamente.");
      } else {
        showErrorAlert("Error", "No se pudo vincular la cuenta de Slack.");
      }
    } catch (err) {
      console.error("Error linking slack:", err);
      showErrorAlert("Error", "Ocurrió un error al intentar vincular.");
    } finally {
      setIsSavingSlack(false);
    }
  };

  const handleUnlinkSlack = async () => {
    setIsSavingSlack(true);
    try {
      const updatedWorker = {
        ...activeWorker,
        slackUsername: undefined
      };

      delete updatedWorker.slackUsername;

      const response = await fetch("/api/workers", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(updatedWorker)
      });

      if (response.ok) {
        setTempSlackUsername("");
        if (onRefreshState) {
          await onRefreshState();
        }
        showSuccessAlert("¡Desvinculado!", "Tu cuenta de Slack ha sido desvinculada.");
      } else {
        showErrorAlert("Error", "No se pudo desvincular la cuenta de Slack.");
      }
    } catch (err) {
      console.error("Error unlinking slack:", err);
      showErrorAlert("Error", "Ocurrió un error al intentar desvincular.");
    } finally {
      setIsSavingSlack(false);
    }
  };

  const handleSendSlackMessage = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!slackMessageText.trim() || chatSending) return;

    if (!activeWorker.slackUsername) {
      showWarningAlert("Falta Vincular", "Por favor, ingresa tu usuario de Slack antes de enviar mensajes.");
      return;
    }

    setChatSending(true);
    try {
      const response = await fetch("/api/messages", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          senderId: activeWorker.id,
          senderName: `${activeWorker.name} (${activeWorker.slackUsername})`,
          senderAvatarUrl: activeWorker.avatarUrl || "https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?w=150",
          text: slackMessageText,
          channel: activeChannel
        })
      });

      if (response.ok) {
        setSlackMessageText("");
        if (onRefreshState) {
          await onRefreshState();
        }
      }
    } catch (error) {
      console.error("Error sending developer Slack message:", error);
    } finally {
      setChatSending(false);
    }
  };

  const filteredMessages = (messages || [])
    .filter(msg => msg.channel === activeChannel);

  // Get tasks assigned to this worker
  const assignedTasks = tasks.filter(t => t.assigneeId === activeWorkerId);

  const selectedTask = tasks.find(t => t.id === selectedTaskId) || assignedTasks[0];
  const isTouch = typeof window !== 'undefined' && ("ontouchstart" in window || navigator.maxTouchPoints > 0);

  const handleCopy = (text: string, id: string) => {
    navigator.clipboard.writeText(text);
    setCopiedText(id);
    setTimeout(() => setCopiedText(null), 2000);
  };

  const getIdeIcon = (type: IdeType) => {
    switch (type) {
      case "vscode": return "💻";
      case "cursor": return "✨";
      case "webstorm": return "⚡";
      case "terminal": return "🐚";
    }
  };

  const getDeepLink = (task: Task) => {
    const gitUrl = `https://github.com/${config.githubOwner}/${config.githubRepo}.git`;
    switch (favoriteIde) {
      case "vscode":
        return `vscode://vscode.git/clone?url=${encodeURIComponent(gitUrl)}`;
      case "cursor":
        return `cursor://vscode.git/clone?url=${encodeURIComponent(gitUrl)}`;
      case "webstorm":
        return `webstorm://clone?url=${encodeURIComponent(gitUrl)}`;
      case "terminal":
        return `git clone ${gitUrl} && cd ${config.githubRepo} && git checkout ${task.branchName}`;
    }
  };

  const terminalCloneCommand = selectedTask 
    ? `git clone https://github.com/${config.githubOwner}/${config.githubRepo}.git\ncd ${config.githubRepo}\ngit checkout ${selectedTask.branchName || "main"}`
    : `git clone https://github.com/${config.githubOwner}/${config.githubRepo}.git`;

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 font-sans items-start">
      {/* Left panel: Worker profiles, IDE selection & Slack Identity */}
      <div className="space-y-6 lg:col-span-3 xl:col-span-2">
        {/* Worker Profiles Selection */}
        {!loggedInWorkerId && (
          <div className="bg-gray-900 border border-gray-800 rounded-2xl p-4 space-y-4">
            <h3 className="text-xs font-semibold text-gray-400 uppercase tracking-wider flex items-center gap-2">
              <User className="w-4 h-4 text-indigo-400" /> Seleccionar Perfil
            </h3>
            
            <div className="space-y-2">
              {workers.map(w => (
                <button
                  key={w.id}
                  onClick={() => {
                    setActiveWorkerId(w.id);
                    setSelectedTaskId(null); // Reset selection
                  }}
                  className={`w-full flex items-center gap-2 p-2 rounded-xl text-left border transition ${
                    activeWorkerId === w.id 
                      ? "bg-indigo-600/10 border-indigo-500/50 text-white" 
                      : "bg-gray-950/20 border-gray-800/40 text-gray-400 hover:bg-gray-800 hover:text-gray-200"
                  }`}
                >
                  {w.avatarUrl ? (
                    <img src={w.avatarUrl} alt={w.name} className="w-8 h-8 rounded-full object-cover" />
                  ) : (
                    <div className="w-8 h-8 rounded-full bg-gray-800 flex items-center justify-center text-xs text-white">
                      {w.name[0]}
                    </div>
                  )}
                  <div>
                    <h4 className="text-xs font-semibold">{w.name}</h4>
                    <span className="text-[10px] text-gray-500 font-mono flex items-center gap-1 mt-0.5">
                      {w.provider === "gitlab" ? (
                        <>
                          <Gitlab className="w-3 h-3 text-orange-400" />
                          <span>@{w.gitlabUsername}</span>
                        </>
                      ) : (
                        <>
                          <Github className="w-3 h-3 text-gray-500" />
                          <span>@{w.githubUsername}</span>
                        </>
                      )}
                    </span>
                  </div>
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Assigned Branches */}
        {activeWorkerId && (
          <div className="bg-gray-900 border border-gray-800 rounded-2xl p-4 space-y-4">
             <h3 className="text-xs font-semibold text-gray-400 uppercase tracking-wider flex items-center gap-2">
               <GitBranch className="w-4 h-4 text-emerald-400" /> Mis Ramas
             </h3>
             <div className="space-y-1.5">
               {tasks.filter(t => t.assigneeId === activeWorkerId && t.branchName).map(task => (
                 <div key={task.id} className="text-xs text-gray-400 font-mono bg-gray-950/40 p-2 rounded-xl border border-gray-800/40 overflow-hidden">
                   <div className="text-emerald-400 font-semibold flex items-center gap-1.5" title={task.branchName}>
                     <span className="shrink-0 text-emerald-500">🌿</span>
                     <span className="truncate">{task.branchName}</span>
                   </div>
                   <div className="text-[10px] text-gray-500 mt-0.5 truncate" title={task.title}>
                     {task.title}
                   </div>
                 </div>
               ))}
               {tasks.filter(t => t.assigneeId === activeWorkerId && t.branchName).length === 0 && (
                 <p className="text-xs text-gray-600 italic">No tienes ramas asignadas</p>
               )}
             </div>
          </div>
        )}

        {/* Favorite IDE Selection with Account Binding */}
        <div className="bg-gray-900 border border-gray-800 rounded-2xl p-4 space-y-4">
          <div className="flex items-center justify-between">
            <div className="space-y-1">
              <h3 className="text-xs font-semibold text-gray-400 uppercase tracking-wider flex items-center gap-2">
                <Laptop className="w-4 h-4 text-emerald-400" /> Entorno Favorito
              </h3>
              <p className="text-[10px] text-gray-500">Configura tu IDE para abrir ramas y clones automáticos.</p>
            </div>
            <button
              onClick={() => {
                setShowIdeConfig(!showIdeConfig);
                if (!editingIde) setEditingIde(favoriteIde);
              }}
              className={`p-1.5 rounded-lg border transition ${
                showIdeConfig 
                  ? "bg-indigo-600/10 border-indigo-500/40 text-indigo-400" 
                  : "bg-gray-950 border-gray-800 text-gray-450 hover:text-white"
              }`}
              title="Vincular Cuentas de IDEs"
            >
              <Settings className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="grid grid-cols-2 gap-2">
            {[
              { id: "vscode", label: "VS Code", desc: "vscode://" },
              { id: "cursor", label: "Cursor AI", desc: "cursor://" },
              { id: "webstorm", label: "WebStorm", desc: "jetbrains://" },
              { id: "terminal", label: "Terminal", desc: "Git CLI" }
            ].map(ide => {
              const isSelected = favoriteIde === ide.id;
              const conn = ideConnections[ide.id];
              const isLinked = conn?.linked;

              return (
                <div
                  key={ide.id}
                  className={`relative flex flex-col p-3 rounded-xl border text-center transition ${
                    isSelected 
                      ? "bg-emerald-600/10 border-emerald-500/50 text-white" 
                      : "bg-gray-950/20 border-gray-800/40 text-gray-400"
                  }`}
                >
                  <button
                    onClick={() => {
                      const newIde = ide.id as IdeType;
                      setFavoriteIde(newIde);
                      setEditingIde(newIde);
                      // Instantly sync IDE selection to backend!
                      fetch("/api/workers", {
                        method: "POST",
                        headers: { "Content-Type": "application/json" },
                        body: JSON.stringify({ ...activeWorker, favoriteIde: newIde })
                      }).then(res => {
                        if (res.ok && onRefreshState) onRefreshState();
                      });

                      if (newIde === "vscode" && selectedTask) {
                        const isTouch = "ontouchstart" in window || navigator.maxTouchPoints > 0;
                        if (isTouch) {
                          navigator.clipboard.writeText(getDeepLink(selectedTask));
                          setCopiedText("Link copiado. Pégalo en tu editor móvil.");
                          setTimeout(() => setCopiedText(null), 3000);
                        } else {
                          window.open(getDeepLink(selectedTask), "_blank");
                        }
                      }
                    }}
                    className="flex-1 flex flex-col items-center justify-center cursor-pointer focus:outline-none"
                  >
                    <span className="text-lg mb-1">{getIdeIcon(ide.id as IdeType)}</span>
                    <span className="text-[11px] font-semibold">{ide.label}</span>
                    <span className="text-[9px] text-gray-500 font-mono mt-0.5">{ide.desc}</span>
                  </button>

                  {/* Linking status indicator & quick gear */}
                  <div className="absolute top-1.5 right-1.5 flex items-center gap-1">
                    {isLinked ? (
                      <span className="w-2 h-2 rounded-full bg-emerald-500" title="Cuenta Vinculada" />
                    ) : (
                      <span className="w-2 h-2 rounded-full bg-gray-700" title="No Vinculado" />
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          {/* Interactive IDE Account configuration drawer */}
          <AnimatePresence>
            {showIdeConfig && editingIde && (
              <motion.div
                initial={{ opacity: 0, height: 0, y: -10 }}
                animate={{ opacity: 1, height: 'auto', y: 0 }}
                exit={{ opacity: 0, height: 0, y: -10 }}
                transition={{ duration: 0.3, ease: "easeInOut" }}
                className="bg-gray-950/60 rounded-xl border border-gray-800/80 p-3.5 space-y-3 overflow-hidden"
              >
              <div className="flex items-center justify-between border-b border-gray-800/60 pb-1.5">
                <div className="flex gap-2">
                  <button 
                    onClick={() => setConfigTab("config")}
                    className={`text-[10px] font-bold uppercase ${configTab === "config" ? "text-indigo-400" : "text-gray-600 hover:text-gray-400"}`}
                  >
                    Configuración
                  </button>
                  <button 
                    onClick={() => setConfigTab("extensions")}
                    className={`text-[10px] font-bold uppercase ${configTab === "extensions" ? "text-indigo-400" : "text-gray-600 hover:text-gray-400"}`}
                  >
                    Extensiones
                  </button>
                </div>
                <button 
                  onClick={() => setShowIdeConfig(false)} 
                  className="text-gray-500 hover:text-white text-[10px]"
                >
                  ✕
                </button>
              </div>

              {configTab === "config" ? (
                <>
                  {/* VS Code Settings Form */}
                  {editingIde === "vscode" && (
                    <div className="space-y-2.5">
                      <div className="bg-indigo-950/30 border border-indigo-900/40 rounded-lg p-2.5 space-y-1">
                        <div className="flex items-center gap-1.5 text-xs text-indigo-300 font-medium">
                          <span className="text-sm">🐱</span>
                          <span>Sincronización Nativa con GitHub</span>
                        </div>
                        <p className="text-[10px] text-gray-400 leading-normal">
                          VS Code utiliza la integración oficial de <strong>GitHub Accounts</strong> para sincronizar configuraciones, extensiones e historial. Se vinculará de manera directa con tu identidad de GitHub.
                        </p>
                      </div>

                      <div className="space-y-1">
                        <label className="block text-[9px] font-bold text-gray-500 uppercase">Usuario de GitHub en VS Code</label>
                        <input
                          type="text"
                          value={ideConnections.vscode.username || ""}
                          onChange={(e) => handleUpdateIdeConnection("vscode", { username: e.target.value })}
                          placeholder="ej: adan-dev"
                          className="w-full bg-gray-900 border border-gray-800 rounded px-2.5 py-1 text-xs text-white placeholder-gray-650 font-mono focus:outline-none focus:border-indigo-500"
                        />
                      </div>
                      <div className="space-y-1">
                        <label className="block text-[9px] font-bold text-gray-500 uppercase">Token de GitHub (Settings Sync / Gist)</label>
                        <input
                          type="password"
                          value={ideConnections.vscode.syncToken || ""}
                          onChange={(e) => handleUpdateIdeConnection("vscode", { syncToken: e.target.value })}
                          placeholder="gho_... o vs_sync_..."
                          className="w-full bg-gray-900 border border-gray-800 rounded px-2.5 py-1 text-xs text-white placeholder-gray-650 font-mono focus:outline-none focus:border-indigo-500"
                        />
                      </div>
                      <div className="space-y-1">
                        <label className="block text-[9px] font-bold text-gray-500 uppercase">Email de Cuenta GitHub</label>
                        <input
                          type="email"
                          value={ideConnections.vscode.email || ""}
                          onChange={(e) => handleUpdateIdeConnection("vscode", { email: e.target.value })}
                          placeholder="ej: usuario@users.noreply.github.com"
                          className="w-full bg-gray-900 border border-gray-800 rounded px-2.5 py-1 text-xs text-white placeholder-gray-650 font-mono focus:outline-none focus:border-indigo-500"
                        />
                      </div>
                      <div className="pt-2">
                        <button
                          onClick={() => window.open("vscode://", "_blank")}
                          className="w-full bg-indigo-600 hover:bg-indigo-500 text-white text-[10px] py-1.5 px-2 rounded font-bold flex items-center justify-center gap-1.5 cursor-pointer"
                        >
                          <span className="text-[11px]">🔗</span>
                          Abrir en VS Code Local
                        </button>
                      </div>
                    </div>
                  )}

                  {/* Cursor AI Settings Form */}
                  {editingIde === "cursor" && (
                    <div className="space-y-2.5">
                      <div className="space-y-1">
                        <label className="block text-[9px] font-bold text-gray-500 uppercase">Email de Cuenta Cursor</label>
                        <input
                          type="email"
                          value={ideConnections.cursor.username || ""}
                          onChange={(e) => handleUpdateIdeConnection("cursor", { username: e.target.value })}
                          placeholder="desarrollador@cursor.sh"
                          className="w-full bg-gray-900 border border-gray-800 rounded px-2.5 py-1 text-xs text-white placeholder-gray-650 font-mono focus:outline-none focus:border-indigo-500"
                        />
                      </div>
                      <div className="space-y-1">
                        <label className="block text-[9px] font-bold text-gray-500 uppercase">API Key / Token OpenAI/Gemini</label>
                        <input
                          type="password"
                          value={ideConnections.cursor.apiKey || ""}
                          onChange={(e) => handleUpdateIdeConnection("cursor", { apiKey: e.target.value })}
                          placeholder="sk-or-gemini-..."
                          className="w-full bg-gray-900 border border-gray-800 rounded px-2.5 py-1 text-xs text-white placeholder-gray-650 font-mono focus:outline-none focus:border-indigo-500"
                        />
                      </div>
                    </div>
                  )}

                  {/* WebStorm Settings Form */}
                  {editingIde === "webstorm" && (
                    <div className="space-y-2.5">
                      <div className="space-y-1">
                        <label className="block text-[9px] font-bold text-gray-500 uppercase">Email de JetBrains Account</label>
                        <input
                          type="email"
                          value={ideConnections.webstorm.accountEmail || ""}
                          onChange={(e) => handleUpdateIdeConnection("webstorm", { accountEmail: e.target.value })}
                          placeholder="licencias@empresa.com"
                          className="w-full bg-gray-900 border border-gray-800 rounded px-2.5 py-1 text-xs text-white placeholder-gray-650 font-mono focus:outline-none focus:border-indigo-500"
                        />
                      </div>
                      <div className="space-y-1">
                        <label className="block text-[9px] font-bold text-gray-500 uppercase">Código de Activación / ID de Suscripción</label>
                        <input
                          type="text"
                          value={ideConnections.webstorm.licenseKey || ""}
                          onChange={(e) => handleUpdateIdeConnection("webstorm", { licenseKey: e.target.value })}
                          placeholder="JB-7391-28A..."
                          className="w-full bg-gray-900 border border-gray-800 rounded px-2.5 py-1 text-xs text-white placeholder-gray-650 font-mono focus:outline-none focus:border-indigo-500"
                        />
                      </div>
                    </div>
                  )}

                  {/* Terminal Settings Form */}
                  {editingIde === "terminal" && (
                    <div className="space-y-2.5">
                      <div className="space-y-1">
                        <label className="block text-[9px] font-bold text-gray-500 uppercase">Git Config Username</label>
                        <input
                          type="text"
                          value={ideConnections.terminal.gitName || ""}
                          onChange={(e) => handleUpdateIdeConnection("terminal", { gitName: e.target.value })}
                          placeholder="Nombre de Git"
                          className="w-full bg-gray-900 border border-gray-800 rounded px-2.5 py-1 text-xs text-white placeholder-gray-650 font-mono focus:outline-none focus:border-indigo-500"
                        />
                      </div>
                      <div className="space-y-1">
                        <label className="block text-[9px] font-bold text-gray-500 uppercase">Git Config Email</label>
                        <input
                          type="email"
                          value={ideConnections.terminal.gitEmail || ""}
                          onChange={(e) => handleUpdateIdeConnection("terminal", { gitEmail: e.target.value })}
                          placeholder="email@proveedor.com"
                          className="w-full bg-gray-900 border border-gray-800 rounded px-2.5 py-1 text-xs text-white placeholder-gray-650 font-mono focus:outline-none focus:border-indigo-500"
                        />
                      </div>
                      <div className="space-y-1">
                        <label className="block text-[9px] font-bold text-gray-500 uppercase">Ruta de Clave SSH</label>
                        <select
                          value={ideConnections.terminal.sshKeyName || "id_ed25519"}
                          onChange={(e) => handleUpdateIdeConnection("terminal", { sshKeyName: e.target.value })}
                          className="w-full bg-gray-900 border border-gray-800 rounded px-2.5 py-1 text-xs text-white font-mono focus:outline-none focus:border-indigo-500"
                        >
                          <option value="id_ed25519">~/.ssh/id_ed25519</option>
                          <option value="id_rsa">~/.ssh/id_rsa</option>
                          <option value="id_ecdsa">~/.ssh/id_ecdsa</option>
                        </select>
                      </div>
                    </div>
                  )}
                </>
              ) : (
                <div className="space-y-2 max-h-[290px] overflow-y-auto">
                  {getExtensionsForIde(editingIde as IdeType, ideConnections, activeWorker).map((ext, idx) => (
                    <div key={idx} className="bg-gray-900/40 p-2.5 rounded-lg border border-gray-850 space-y-1">
                      <div className="flex items-center justify-between">
                        <span className="text-[11px] font-bold text-gray-250 flex items-center gap-1.5">
                          <span className="text-xs">{ext.icon}</span>
                          {ext.name}
                        </span>
                        <span className={`text-[8px] px-1 rounded-md font-semibold font-mono ${
                          ext.status === "ACTIVE"
                            ? "bg-emerald-950/50 text-emerald-400 border border-emerald-900/30"
                            : "bg-amber-950/50 text-amber-500 border border-amber-900/30"
                        }`}>
                          {ext.status === "ACTIVE" ? "ACTIVA" : "INACTIVA"}
                        </span>
                      </div>
                      <p className="text-[10px] text-gray-450 leading-relaxed">{ext.description}</p>
                    </div>
                  ))}
                </div>
              )}

              {/* Linking action buttons */}
              <div className="flex gap-2 pt-2 border-t border-gray-800/60">
                {ideConnections[editingIde]?.linked ? (
                  <button
                    type="button"
                    onClick={() => handleUpdateIdeConnection(editingIde, { linked: false })}
                    className="flex-1 bg-red-950/40 border border-red-900/60 text-red-400 text-[10px] font-semibold py-1 rounded hover:bg-red-950/60 transition cursor-pointer"
                  >
                    Desvincular Cuenta
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => handleUpdateIdeConnection(editingIde, { linked: true })}
                    className="flex-1 bg-emerald-650 hover:bg-emerald-600 text-white text-[10px] font-bold py-1 rounded transition cursor-pointer"
                  >
                    Vincular Cuenta Activa
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setShowIdeConfig(false)}
                  className="bg-gray-800 border border-gray-750 text-gray-300 text-[10px] px-3 py-1 rounded hover:bg-gray-700 transition cursor-pointer"
                >
                  Guardar
                </button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
        </div>


        {/* Slack Identity Binding Section */}
        <div className="bg-gray-900 border border-gray-800 rounded-2xl p-4 space-y-4">
          <div className="space-y-1">
            <h3 className="text-xs font-semibold text-gray-400 uppercase tracking-wider flex items-center gap-2">
              <Slack className="w-4 h-4 text-indigo-400" /> Identidad Slack
            </h3>
            <p className="text-[10px] text-gray-500">Vincula tu cuenta de Slack para reportar progreso al líder.</p>
          </div>

          {activeWorker.slackUsername ? (
            <div className="bg-gray-950 p-3 rounded-xl border border-gray-800/60 flex items-center justify-between">
              <div className="flex items-center gap-1.5 overflow-hidden">
                <div className="w-1.5 h-1.5 rounded-full bg-indigo-500 animate-pulse shrink-0"></div>
                <span className="text-xs font-mono font-semibold text-indigo-400 truncate">{activeWorker.slackUsername}</span>
              </div>
              <button
                onClick={handleUnlinkSlack}
                className="text-[10px] text-gray-500 hover:text-red-400 font-mono underline shrink-0 cursor-pointer"
              >
                Desvincular
              </button>
            </div>
          ) : (
            <div className="space-y-2">
              <div className="relative flex items-center">
                <span className="absolute left-2.5 text-xs font-semibold text-gray-500 font-mono">@</span>
                <input
                  type="text"
                  placeholder="usuario_slack"
                  value={tempSlackUsername}
                  onChange={(e) => {
                    let val = e.target.value;
                    if (val.startsWith("@")) val = val.substring(1);
                    setTempSlackUsername(val);
                  }}
                  className="w-full bg-gray-950 border border-gray-800 focus:border-indigo-500 rounded-lg py-1.5 pl-6 pr-16 text-xs text-white placeholder-gray-650 focus:outline-none font-mono"
                  onKeyDown={(e) => {
                    if (e.key === "Enter") handleLinkSlack();
                  }}
                />
                <button
                  onClick={handleLinkSlack}
                  disabled={isSavingSlack || !tempSlackUsername.trim()}
                  className="absolute right-1 bg-indigo-600 hover:bg-indigo-500 disabled:bg-gray-800 disabled:text-gray-500 text-[10px] font-semibold text-white px-2 py-1 rounded-md transition cursor-pointer"
                >
                  {isSavingSlack ? "Sinc..." : "Vincular"}
                </button>
              </div>
              <p className="text-[9px] text-gray-500 italic">
                Letras, números, puntos o guiones.
              </p>
            </div>
          )}
        </div>
      </div>

      {/* Middle panel: Assigned Tasks & Integrated Workspace */}
      <div className="lg:col-span-6 xl:col-span-8 space-y-6">
        {/* Featured Developer Project Hub */}
        <DeveloperProjectHub
          worker={activeWorker}
          config={config}
          favoriteIde={favoriteIde}
          onNavigateToTasks={() => {
            document.getElementById("my-assigned-tasks-section")?.scrollIntoView({ behavior: "smooth" });
          }}
        />

        {/* Tasks list */}
        <div id="my-assigned-tasks-section" className="bg-gray-900 border border-gray-800 rounded-2xl p-4 scroll-mt-6">
          <div className="flex items-center justify-between border-b border-gray-800 pb-2 mb-3">
            <div>
              <h2 className="text-sm font-semibold text-white flex items-center gap-1.5">
                <Code2 className="w-4.5 h-4.5 text-indigo-400" />
                Mis Tareas Asignadas de Trello
              </h2>
              <p className="text-xs text-gray-400">Desarrollador activo: <strong className="text-white">{activeWorker.name}</strong></p>
            </div>
            <span className="bg-indigo-950 text-indigo-400 border border-indigo-900/50 text-xs px-2.5 py-0.5 rounded-full font-semibold font-mono">
              {assignedTasks.length} Tareas
            </span>
          </div>

          {assignedTasks.length === 0 ? (
            <div className="text-center py-10 bg-gray-950/20 rounded-xl border border-dashed border-gray-800">
              <Sparkles className="w-8 h-8 text-indigo-400/30 mx-auto mb-2" />
              <p className="text-xs text-gray-500">No tienes tareas asignadas actualmente en Trello.</p>
              <p className="text-[11px] text-gray-600 mt-1">Regresa al Panel de Liderazgo para asignarte una tarea.</p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {assignedTasks.map(task => {
                const isSelected = selectedTask?.id === task.id;
                return (
                  <button
                    key={task.id}
                    onClick={() => setSelectedTaskId(task.id)}
                    className={`w-full text-left p-4 rounded-xl border transition flex flex-col justify-between h-[140px] relative ${
                      isSelected 
                        ? "bg-gray-800 border-indigo-500/80 shadow-md shadow-indigo-600/5" 
                        : "bg-gray-950/40 border-gray-800/60 hover:border-gray-700 hover:bg-gray-800/30"
                    }`}
                  >
                    <div className="space-y-1.5 w-full">
                      <div className="flex items-center justify-between">
                        <span className="text-[9px] font-mono text-indigo-400 bg-indigo-950 px-2 py-0.5 rounded border border-indigo-900/40">
                          #{task.id}
                        </span>
                        <span className={`text-[9px] px-2 py-0.5 rounded-full font-mono font-medium ${
                          task.workerCompleted || task.listId === "list-done" || task.listId === config.trelloDoneListId
                            ? "bg-emerald-950 text-emerald-400 border border-emerald-900/30" 
                            : "bg-yellow-950 text-yellow-400 border border-yellow-900/30"
                        }`}>
                          {task.workerCompleted || task.listId === "list-done" || task.listId === config.trelloDoneListId ? "Completado" : task.listName}
                        </span>
                      </div>
                      <h4 className="text-xs font-semibold text-white line-clamp-1">{task.title}</h4>
                      <p className="text-[11px] text-gray-400 line-clamp-2 leading-relaxed">{task.description}</p>
                    </div>

                    {task.branchName && (
                      <div className="w-full pt-2 border-t border-gray-800/60 flex items-center justify-between text-[10px] font-mono text-emerald-400">
                        <span className="truncate max-w-[170px]">🌿 {task.branchName}</span>
                        <span className="text-gray-500 text-[9px]">Check Checked</span>
                      </div>
                    )}
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Selected Task Details and Local Workspace opening */}
        {selectedTask && (
          <div className="space-y-6">
            {/* Quick checkout instructions */}
            <div className="bg-gray-900 border border-gray-800 rounded-2xl p-4 space-y-4">
              <div className="flex items-start justify-between">
                <div>
                  <span className="text-[10px] font-mono text-gray-500">TRABAJANDO EN LA TAREA #{selectedTask.id}</span>
                  <h3 className="text-sm font-semibold text-white mt-1">{selectedTask.title}</h3>
                </div>
                {selectedTask.githubPrUrl && (
                  <a
                    href={selectedTask.githubPrUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="bg-purple-950 border border-purple-900 text-purple-400 hover:text-purple-300 text-xs px-2.5 py-1 rounded flex items-center gap-1 font-semibold"
                  >
                    <GitPullRequest className="w-3.5 h-3.5" /> PR Abierto
                  </a>
                )}
              </div>

              {/* Local environment open triggers */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2">
                {/* Visual Open in IDE link */}
                <div className="bg-gray-950/60 p-4 rounded-xl border border-gray-800/80 flex flex-col justify-between">
                  <div className="space-y-1">
                    <h4 className="text-xs font-semibold text-white flex items-center gap-1.5">
                      <span>{getIdeIcon(favoriteIde)}</span> Abrir en {favoriteIde.toUpperCase()}
                    </h4>
                    <p className="text-[11px] text-gray-400 leading-relaxed">
                      Lanza un protocolo URI profundo para clonar y hacer checkout automático de la rama asignada en tu {favoriteIde} local de inmediato.
                    </p>
                  </div>
                  <div className="pt-4">
                    {favoriteIde === "terminal" ? (
                      <button
                        onClick={() => handleCopy(terminalCloneCommand, "term-cli")}
                        className="w-full bg-emerald-600 hover:bg-emerald-500 text-white font-medium text-xs px-4 py-1.5 rounded-lg flex items-center justify-center gap-2 transition cursor-pointer"
                      >
                        {copiedText === "term-cli" ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                        Copiar Comandos CLI
                      </button>
                    ) : (
                      <a
                        href={getDeepLink(selectedTask)}
                        className="w-full bg-indigo-600 hover:bg-indigo-500 text-white font-medium text-xs px-4 py-1.5 rounded-lg flex items-center justify-center gap-1.5 transition text-center"
                      >
                        Abrir Entorno {favoriteIde.toUpperCase()}
                        <ExternalLink className="w-3 h-3" />
                      </a>
                    )}
                  </div>
                </div>

                {/* Clone Commands Terminal view */}
                <div className="bg-gray-950 p-4 rounded-xl border border-gray-800 font-mono text-[10px] space-y-2 flex flex-col justify-between">
                  <div>
                    <div className="flex items-center justify-between text-gray-500 uppercase tracking-wider font-semibold border-b border-gray-850 pb-1.5 mb-2">
                      <span className="flex items-center gap-1"><TerminalIcon className="w-3.5 h-3.5" /> Terminal Git</span>
                      <button 
                        onClick={() => handleCopy(terminalCloneCommand, "terminal-command")}
                        className="text-[9px] hover:text-gray-300 flex items-center gap-1"
                      >
                        {copiedText === "terminal-command" ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
                        {copiedText === "terminal-command" ? "Copiado" : "Copiar"}
                      </button>
                    </div>
                    <div className="space-y-1 text-gray-300">
                      <div><span className="text-gray-500">$</span> git clone https://github.com/{config.githubOwner}/{config.githubRepo}.git</div>
                      <div><span className="text-gray-500">$</span> cd {config.githubRepo}</div>
                      <div><span className="text-gray-500">$</span> git checkout <span className="text-emerald-400">{selectedTask.branchName || "main"}</span></div>
                    </div>
                  </div>
                  <span className="text-[9px] text-gray-500 block leading-normal mt-2">
                    Las ramas se mapean en Trello al instante sin terminales locales si utilizas el entorno integrado inferior.
                  </span>
                </div>
              </div>
            </div>

            {/* Integrated Workspace Editor embedded directly */}
            {selectedTask.branchName && ideConnections[favoriteIde]?.linked ? (
              <div className="space-y-2">
                <div className="flex items-center justify-between px-1">
                  <h3 className="text-xs font-semibold text-gray-400 uppercase tracking-wider flex items-center gap-1.5">
                    <FileCode className="w-4 h-4 text-indigo-400" /> {isTouch ? "Editor Móvil Provisorio" : "Editor Integrado de Código"}
                  </h3>
                  <span className="text-[10px] text-gray-500">{isTouch ? "Edición de código simplificada" : "Prueba cambios y haz push de forma instantánea"}</span>
                </div>
                {isTouch ? (
                  <MobileCodeEditor 
                    initialCode={`// Código principal para: ${selectedTask.title}\nconsole.log("Iniciando desarrollo para la tarea: ${selectedTask.id}...");\n\nfunction resolverTarea() {\n  // TODO: Implementar la lógica principal\n  console.log("Desarrollo en proceso en la rama ${selectedTask.branchName || `feature/task-${selectedTask.id.slice(-4)}`}");\n  \n  const resultado = "Sincronización de repositorios completada sin git clone manual";\n  console.log("Resultado:", resultado);\n  return resultado;\n}\n\nresolverTarea();\n`}
                    onSave={(code) => {
                      showSuccessAlert("¡Guardado!", "Los cambios se guardaron de forma provisional.");
                      console.log("Saving code:", code);
                    }}
                  />
                ) : (
                  <WorkspaceSim 
                    task={selectedTask} 
                    ideType={favoriteIde}
                    config={config}
                    activeWorker={activeWorker}
                    ideConnections={ideConnections}
                    onCommitSuccess={onCommitSuccess}
                  />
                )}
              </div>
            ) : selectedTask.branchName ? (
              <div className="bg-gray-900 border border-gray-850 p-6 rounded-2xl text-center text-xs text-gray-400 space-y-3">
                <p>El entorno de desarrollo {favoriteIde.toUpperCase()} no ha sido configurado en tu Dashboard.</p>
                <p className="text-gray-500 text-[11px]">Por favor, activa la conexión para este IDE en el panel de configuración superior para habilitar el Editor Integrado y la Terminal.</p>
                <button 
                  onClick={() => {
                    setShowIdeConfig(true);
                    setEditingIde(favoriteIde);
                  }} 
                  className="bg-indigo-650/20 hover:bg-indigo-600/30 text-indigo-300 font-mono text-[10px] uppercase font-bold px-3 py-1.5 rounded-lg border border-indigo-900/50 transition cursor-pointer"
                >
                  Vincular {favoriteIde.toUpperCase()} ahora
                </button>
              </div>
            ) : (
              <div className="bg-gray-950/40 p-6 rounded-2xl border border-gray-800 text-center text-xs text-gray-500 font-sans">
                La rama de desarrollo se creará en cuanto el Líder confirme la automatización de la tarea.
              </div>
            )}
          </div>
        )}
      </div>

      {/* Right panel: Live Slack Chat Sidebar */}
      <div className="lg:col-span-3 xl:col-span-2 space-y-6">
        {!activeWorker.slackUsername ? (
          <div className="flex flex-col h-[590px] xl:h-[640px] bg-gray-900/90 border border-gray-800 rounded-2xl overflow-hidden shadow-xl">
            <div className="bg-gray-950 p-4 border-b border-gray-850 flex items-center justify-between shrink-0">
              <div className="flex items-center gap-2">
                <Slack className="w-4 h-4 text-gray-500" />
                <span className="text-xs font-bold text-gray-400 font-mono">Slack</span>
              </div>
            </div>
            <div className="flex-1 flex flex-col items-center justify-center text-center px-6 py-8 bg-gray-950/20 space-y-4">
              <div className="w-12 h-12 rounded-full bg-gray-900/80 border border-gray-800 flex items-center justify-center text-gray-500 animate-pulse">
                <Slack className="w-6 h-6 text-indigo-400/80" />
              </div>
              <div className="space-y-1">
                <p className="text-xs font-semibold text-white">Slack No Vinculado</p>
                <p className="text-[11px] text-gray-400 leading-relaxed max-w-[220px] mx-auto">
                  Vincula tu cuenta de Slack en la sección de "Identidad Slack" de la izquierda para comenzar a chatear con el equipo de desarrollo y recibir alertas en tiempo real.
                </p>
              </div>
            </div>
          </div>
        ) : (
          <div className="flex flex-col h-[590px] xl:h-[640px] bg-gray-900/90 border border-gray-800 rounded-2xl overflow-hidden shadow-xl">
            {/* Slack Header */}
            <div className="bg-gray-950 p-4 border-b border-gray-850 flex items-center justify-between shrink-0">
              <div className="flex items-center gap-2">
                <div className="w-2.5 h-2.5 rounded-full bg-indigo-500 animate-pulse"></div>
                <div>
                  <h3 className="text-xs font-bold text-white tracking-wide uppercase font-mono flex items-center gap-1.5">
                    {activeChannel}
                  </h3>
                  <p className="text-[9px] text-gray-500 font-mono">Slack Conectado • {filteredMessages.length} mensajes</p>
                </div>
              </div>
            </div>

            {/* Channel Selector Row */}
            <div className="flex gap-1.5 px-3 py-2 bg-gray-950 border-b border-gray-850 overflow-x-auto scrollbar-thin scrollbar-thumb-gray-800 scrollbar-track-transparent shrink-0">
              {["#general", "#desarrollo", "#alertas-bot", "#random"].map(chan => (
                <button
                   key={chan}
                   onClick={() => setActiveChannel(chan)}
                   className={`px-2.5 py-1 rounded-md text-[10px] font-mono font-medium transition shrink-0 cursor-pointer ${
                     activeChannel === chan 
                       ? "bg-indigo-950/50 text-indigo-300 border border-indigo-900/45" 
                       : "text-gray-400 hover:text-white hover:bg-gray-900"
                   }`}
                >
                  {chan}
                </button>
              ))}
            </div>

            {/* Connected user status */}
            <div className="bg-gray-950/60 p-3 border-b border-gray-850/80 shrink-0">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-1.5 text-[10px] text-gray-400">
                  <span className="font-semibold text-gray-300">Usuario de Slack:</span>
                  <span className="font-mono bg-indigo-950/40 text-indigo-400 border border-indigo-900/30 px-1.5 py-0.5 rounded truncate max-w-[120px]">
                    {activeWorker.slackUsername}
                  </span>
                </div>
                <button
                  onClick={handleUnlinkSlack}
                  className="text-[9px] text-gray-500 hover:text-red-400 font-mono underline cursor-pointer shrink-0"
                >
                  Desvincular
                </button>
              </div>
            </div>

            {/* Message stream */}
            <div ref={chatContainerRef} className="flex-1 overflow-y-auto p-4 space-y-3.5 bg-gray-950/20">
              {filteredMessages.length === 0 ? (
                <div className="h-full flex flex-col items-center justify-center text-center p-6 text-gray-650">
                  <p className="text-[10px] font-mono">No hay mensajes en {activeChannel}</p>
                </div>
              ) : (
                <>
                  {filteredMessages.map((msg) => {
                    if (msg.isSystem) {
                      return (
                        <div key={msg.id} className="p-2.5 rounded-xl bg-gray-950/40 border border-gray-850/50 flex items-start gap-2.5">
                          <div className="w-5 h-5 rounded-md bg-indigo-950 flex items-center justify-center text-[10px] shrink-0 border border-indigo-900/30">
                            🤖
                          </div>
                          <div className="flex-1 min-w-0">
                            <p className="text-[10px] text-indigo-400 font-semibold font-mono flex items-center gap-1.5">
                              {msg.senderName}
                              <span className="text-[8px] text-gray-500 font-normal">
                                {new Date(msg.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                              </span>
                            </p>
                            <p className="text-[10px] text-gray-300 mt-1 leading-relaxed whitespace-pre-wrap">
                              {msg.text}
                            </p>
                          </div>
                        </div>
                      );
                    }

                    return (
                      <div key={msg.id} className="flex gap-2.5 items-start">
                        <img
                          src={msg.senderAvatarUrl || "https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?w=150"}
                          alt={msg.senderName}
                          className="w-7 h-7 rounded-md object-cover border border-gray-850 shrink-0"
                          referrerPolicy="no-referrer"
                        />
                        <div className="flex-1 min-w-0">
                          <div className="flex items-baseline gap-1.5">
                            <span className="text-[10px] font-bold text-white truncate">{msg.senderName}</span>
                            <span className="text-[8px] text-gray-500 font-mono">
                              {new Date(msg.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                            </span>
                          </div>
                          <p className="text-[11px] text-gray-300 mt-0.5 leading-relaxed break-words whitespace-pre-wrap">
                            {msg.text}
                          </p>
                        </div>
                      </div>
                    );
                  })}
                </>
              )}
            </div>

            {/* Input box */}
            <form onSubmit={handleSendSlackMessage} className="p-3 bg-gray-950 border-t border-gray-850">
              <div className="relative flex items-center">
                <input
                  type="text"
                  placeholder={`Enviar mensaje a ${activeChannel}...`}
                  value={slackMessageText}
                  onChange={(e) => setSlackMessageText(e.target.value)}
                  className="w-full bg-gray-950 border border-gray-850 focus:border-indigo-500 text-xs text-white placeholder-gray-600 rounded-xl pl-3 pr-10 py-2.5 focus:outline-none font-sans"
                />
                <button
                  type="submit"
                  disabled={chatSending || !slackMessageText.trim()}
                  className="absolute right-1.5 p-1.5 rounded-lg text-indigo-500 hover:text-indigo-400 hover:bg-indigo-950/50 disabled:opacity-40 disabled:hover:bg-transparent transition shrink-0 cursor-pointer"
                >
                  <Send className="w-3.5 h-3.5" />
                </button>
              </div>
            </form>
          </div>
        )}
      </div>
    </div>
  );
}
