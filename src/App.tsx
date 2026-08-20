/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect } from "react";
import { 
  GitBranch, 
  Terminal, 
  ShieldCheck, 
  Settings, 
  Briefcase, 
  User, 
  Loader2, 
  Activity, 
  Sparkles, 
  Globe,
  LogOut,
  ChevronDown
} from "lucide-react";
import { motion, AnimatePresence } from "motion/react";
import { ServerState, AppConfig, Task, WorkerProfile, BranchLog } from "./types";
import LeaderDashboard from "./components/LeaderDashboard";
import WorkerDashboard from "./components/WorkerDashboard";
import ConfigPanel from "./components/ConfigPanel";
import WorkerConfigPanel from "./components/WorkerConfigPanel";
import Login from "./components/Login";
import { RegistrationForm } from "./components/RegistrationForm";
import { BootstrapWizard } from "./components/BootstrapWizard";
import { DeveloperRegistration } from "./components/DeveloperRegistration";
import { StartupScreen } from "./components/StartupScreen";
import { apiFetch } from "./lib/apiClient";

export default function App() {
  const [state, setState] = useState<ServerState | null>(null);
  const [loading, setLoading] = useState(true);
  const [startupError, setStartupError] = useState<string | null>(null);
  const [diagnostics, setDiagnostics] = useState<{
    apiConnected: boolean;
    storageEngine: string;
    storageConnected: boolean;
    hasLeader: boolean;
    bootstrapCompleted: boolean;
    errorMessage?: string;
  }>({
    apiConnected: false,
    storageEngine: "local",
    storageConnected: true,
    hasLeader: true,
    bootstrapCompleted: true
  });
  
  // Session management: store role and logged-in worker ID
  const [session, setSession] = useState<{ role: "leader" | "worker"; workerId?: string } | null>(() => {
    // Clear old localStorage to ensure clean migration to sessionStorage
    localStorage.removeItem("autoflow_session");
    
    const saved = sessionStorage.getItem("autoflow_session");
    if (saved) {
      try {
        return JSON.parse(saved);
      } catch (e) {
        return null;
      }
    }
    return null;
  });

  const [activeTab, setActiveTab] = useState<"leader" | "worker" | "config">(() => {
    const saved = sessionStorage.getItem("autoflow_session");
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        if (parsed.role === "worker") return "worker";
      } catch (e) {}
    }
    return "leader";
  });

  const [isProfileMenuOpen, setIsProfileMenuOpen] = useState(false);

  const [isRegistering, setIsRegistering] = useState(false);
  const [isDevRegistering, setIsDevRegistering] = useState(() => {
    return window.location.pathname === "/register/developer" || window.location.search.includes("token=");
  });

  const [bootstrapStatus, setBootstrapStatus] = useState<{
    state: string;
    hasLeader: boolean;
    bootstrapCompleted: boolean;
  } | null>(null);

  // Fetch initial state from Express backend
  const fetchState = async () => {
    try {
      // 1. Check API & Storage Health
      const healthRes = await apiFetch("/api/health").catch(() => null);
      if (healthRes && healthRes.ok) {
        const healthData = await healthRes.json().catch(() => null);
        if (healthData) {
          setDiagnostics(prev => ({
            ...prev,
            apiConnected: true,
            storageEngine: healthData.database?.engine || "sqlite",
            storageConnected: healthData.storage?.status === "connected" || healthData.storage?.status === "ready",
            hasLeader: healthData.bootstrap?.hasLeader ?? true,
            bootstrapCompleted: healthData.bootstrap?.bootstrapCompleted ?? true,
            errorMessage: undefined
          }));
        }
      }

      // 2. Check Bootstrap Status
      const bsRes = await apiFetch("/api/bootstrap/status").catch(() => null);
      if (bsRes && bsRes.ok) {
        const bsData = await bsRes.json().catch(() => null);
        if (bsData) {
          setBootstrapStatus(bsData);
          setDiagnostics(prev => ({
            ...prev,
            hasLeader: bsData.hasLeader,
            bootstrapCompleted: bsData.bootstrapCompleted
          }));
        }
      }

      // 3. Fetch App State
      const response = await apiFetch("/api/state");
      const contentType = response.headers.get("content-type");
      if (response.ok && contentType && contentType.includes("application/json")) {
        const data: ServerState = await response.json();
        setState(data);
        setStartupError(null);
      }
    } catch (error: any) {
      console.error("Error loading state from server:", error);
      setStartupError(error?.message || "No se pudo establecer conexión con el backend.");
      setDiagnostics(prev => ({
        ...prev,
        errorMessage: error?.message || "Error al conectar con la API"
      }));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchState();
    // Poll the server state every 3 seconds for real-time Slack chat and task updates
    const interval = setInterval(fetchState, 3000);
    return () => clearInterval(interval);
  }, []);

  // Save Settings Config
  const handleSaveConfig = async (newConfig: Partial<AppConfig>): Promise<boolean> => {
    try {
      const response = await apiFetch("/api/config", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(newConfig)
      });
      if (response.ok) {
        await fetchState();
        return true;
      }
    } catch (error) {
      console.error("Error saving config:", error);
    }
    return false;
  };

  // Assign Task and Create Branch
  const handleAssignTask = async (taskId: string, workerId: string): Promise<{ success: boolean; message: string }> => {
    try {
      const response = await apiFetch("/api/task/assign", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ taskId, workerId })
      });
      const result = await response.json();
      if (response.ok) {
        await fetchState();
        return { success: true, message: result.message };
      } else {
        return { success: false, message: result.error || "Ocurrió un error al asignar la tarea." };
      }
    } catch (error: any) {
      console.error("Error assigning task:", error);
      return { success: false, message: error.message || "Error al comunicarse con el servidor." };
    }
  };

  // Create GitHub Pull Request
  const handleCreatePR = async (taskId: string): Promise<{ success: boolean; message: string }> => {
    try {
      const response = await apiFetch("/api/task/create-pr", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ taskId })
      });
      const result = await response.json();
      if (response.ok) {
        await fetchState();
        return { success: true, message: result.message };
      } else {
        return { success: false, message: result.error || "Ocurrió un error al crear el Pull Request." };
      }
    } catch (error: any) {
      console.error("Error creating PR:", error);
      return { success: false, message: error.message || "Error al conectarse con GitHub." };
    }
  };

  // Synchronize Tasks from Trello board
  const handleRefreshTrello = async (): Promise<{ success: boolean; message: string }> => {
    try {
      const response = await apiFetch("/api/trello/refresh", { method: "POST" });
      const result = await response.json();
      if (response.ok) {
        await fetchState();
        return { success: true, message: result.message };
      } else {
        return { success: false, message: result.error || "No se pudieron sincronizar las tarjetas de Trello." };
      }
    } catch (error: any) {
      console.error("Error refreshing Trello:", error);
      return { success: false, message: error.message || "Error de conexión." };
    }
  };

  // Invite Contributor / Collaborator on GitHub/GitLab
  const handleInviteCollaborator = async (username: string, name: string, email?: string, provider: "github" | "gitlab" = "github"): Promise<{ success: boolean; message: string }> => {
    try {
      const response = await apiFetch("/api/github/invite-collaborator", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          githubUsername: provider === "github" ? username : undefined,
          gitlabUsername: provider === "gitlab" ? username : undefined,
          name,
          email,
          provider
        })
      });
      const result = await response.json();
      if (response.ok) {
        await fetchState();
        return { success: true, message: result.message };
      } else {
        return { success: false, message: result.error || "Ocurrió un error al enviar la invitación." };
      }
    } catch (error: any) {
      console.error("Error inviting collaborator:", error);
      return { success: false, message: error.message || "Error al comunicarse con el servidor." };
    }
  };

  // Create a new Task on Trello and Local State
  const handleCreateTask = async (title: string, description: string): Promise<{ success: boolean; message: string }> => {
    try {
      const response = await apiFetch("/api/task/create", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title, description })
      });
      const result = await response.json();
      if (response.ok) {
        await fetchState();
        return { success: true, message: result.message };
      } else {
        return { success: false, message: result.error || "Ocurrió un error al crear la tarea." };
      }
    } catch (error: any) {
      console.error("Error creating task:", error);
      return { success: false, message: error.message || "Error al comunicarse con el servidor." };
    }
  };

  // Re-fetch state once worker pushes code
  const handleCommitSuccess = async (taskId: string) => {
    try {
      await apiFetch("/api/task/complete", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ taskId })
      });
    } catch (error) {
      console.error("Error completing task:", error);
    }
    // We update local state
    await fetchState();
  };

  if (loading || !state) {
    return (
      <StartupScreen
        status={startupError ? "ERROR" : "STARTING"}
        diagnostics={diagnostics}
        onRetry={() => {
          setLoading(true);
          setStartupError(null);
          fetchState();
        }}
        onContinueAnyway={() => {
          setLoading(false);
          setStartupError(null);
        }}
      />
    );
  }

  // FIRST-RUN BOOTSTRAP: If application is uninitialized or has no Project Leader, show Bootstrap Wizard
  if (bootstrapStatus && (!bootstrapStatus.hasLeader || !bootstrapStatus.bootstrapCompleted)) {
    return (
      <BootstrapWizard 
        onBootstrapComplete={(token, email) => {
          setSession({ role: "leader", email });
          sessionStorage.setItem("autoflow_session", JSON.stringify({ role: "leader", email }));
          sessionStorage.setItem("autoflow_token", token);
          setActiveTab("leader");
          fetchState();
        }} 
      />
    );
  }

  // Developer Registration Screen
  if (isDevRegistering) {
    return (
      <DeveloperRegistration 
        onBackToLogin={() => setIsDevRegistering(false)} 
      />
    );
  }

  // Redirect to login if session is empty
  if (!session) {
    return isRegistering ? (
      <RegistrationForm onBackToLogin={() => setIsRegistering(false)} />
    ) : (
      <Login 
        workers={state.workers} 
        config={state.config} 
        onLoginSuccess={(newSession) => {
          setSession(newSession);
          sessionStorage.setItem("autoflow_session", JSON.stringify(newSession));
          if (newSession.role === "leader") {
            setActiveTab("leader");
          } else {
            setActiveTab("worker");
          }
        }} 
        setIsRegistering={setIsRegistering}
      />
    );
  }

  const handleLogout = () => {
    setSession(null);
    sessionStorage.removeItem("autoflow_session");
    localStorage.removeItem("autoflow_session");
  };

  const currentWorker = session.role === "worker" 
    ? state.workers.find(w => w.id === session.workerId)
    : null;

  return (
    <div className="min-h-screen bg-[#0d1117] text-[#c9d1d9] flex flex-col font-sans">
      {/* Visual Navigation Header */}
      <header className="border-b border-gray-800 bg-gray-900 sticky top-0 z-40">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-14 flex items-center justify-between">
          <div className="flex items-center gap-4">
            <div className="hidden sm:flex items-center gap-2 px-3 py-1 bg-gray-850 rounded-md border border-gray-800">
              <div className="w-2 h-2 rounded-full bg-emerald-500 shadow-[0_0_8px_#10b981]"></div>
              <span className="text-[10px] font-mono tracking-tight uppercase text-[#8b949e]">Conectado</span>
            </div>
            <div className="h-4 w-[1px] bg-gray-800 hidden sm:block"></div>
            <div className="flex items-center gap-2">
              <h1 className="font-bold text-sm tracking-widest uppercase text-white font-mono">DevWorkspace</h1>
              <span className="text-[9px] bg-indigo-600/10 text-indigo-400 px-1.5 py-0.5 rounded border border-indigo-900/40 uppercase font-mono font-bold">AutoFlow</span>
            </div>
          </div>

          {/* Quick status indicator */}
          <div className="hidden lg:flex items-center gap-3 bg-gray-900/60 px-3.5 py-1.5 rounded-full border border-gray-800">
            <span className="flex h-2 w-2 relative">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full opacity-75 bg-indigo-400"></span>
              <span className="relative inline-flex rounded-full h-2 w-2 bg-indigo-500"></span>
            </span>
            <span className="text-[10px] font-mono font-medium text-gray-400 flex items-center gap-1">
              <Globe className="w-3 h-3 text-indigo-400 inline" /> Producción Operativa
            </span>
            {state.config.githubOwner && state.config.githubRepo && (
              <>
                <span className="text-gray-700">|</span>
                <span className="text-[10px] font-mono text-indigo-300 truncate max-w-[120px]">
                  {state.config.githubOwner}/{state.config.githubRepo}
                </span>
              </>
            )}
          </div>

          {/* Role selector Tabs or Profile view */}
          <div className="flex items-center gap-3">
            {/* Profile Dropdown Container */}
            <div className="relative">
              {/* Profile click-outside overlay */}
              {isProfileMenuOpen && (
                <div 
                  className="fixed inset-0 z-40 bg-transparent" 
                  onClick={() => setIsProfileMenuOpen(false)}
                />
              )}

              {/* Profile User Identity Trigger Button */}
              <button
                onClick={() => setIsProfileMenuOpen(!isProfileMenuOpen)}
                className={`flex items-center gap-2 px-3 py-1.5 bg-gray-950 rounded-xl border transition-all duration-150 cursor-pointer select-none relative z-50 ${
                  isProfileMenuOpen ? "border-indigo-500 bg-gray-900" : "border-gray-850 hover:border-gray-700"
                }`}
              >
                {session.role === "leader" ? (
                  <>
                    <div className="w-5 h-5 rounded-full bg-indigo-600 flex items-center justify-center text-[10px] font-bold text-white overflow-hidden flex-shrink-0">
                      {state.config.leaderAvatarUrl ? (
                        <img src={state.config.leaderAvatarUrl} alt="avatar" className="w-full h-full object-cover" />
                      ) : (
                        state.config.leaderName ? state.config.leaderName[0] : "L"
                      )}
                    </div>
                    <span className="text-xs font-semibold text-gray-200 truncate max-w-[80px] sm:max-w-[120px]">
                      {state.config.leaderName || "Líder"}
                    </span>
                  </>
                ) : (
                  <>
                    <div className="w-5 h-5 rounded-full bg-emerald-600 flex items-center justify-center text-[10px] font-bold text-white overflow-hidden flex-shrink-0">
                      {currentWorker?.avatarUrl ? (
                        <img src={currentWorker.avatarUrl} alt="avatar" className="w-full h-full object-cover" />
                      ) : (
                        currentWorker?.name[0] || "D"
                      )}
                    </div>
                    <span className="text-xs font-semibold text-gray-200 truncate max-w-[80px] sm:max-w-[120px]">
                      {currentWorker?.name || "Desarrollador"}
                    </span>
                  </>
                )}
                <ChevronDown className={`w-3.5 h-3.5 text-gray-500 transition-transform duration-200 ${
                  isProfileMenuOpen ? "transform rotate-180 text-indigo-400" : ""
                }`} />
              </button>

              {/* Profile Dropdown Menu */}
              {isProfileMenuOpen && (
                <div className="absolute right-0 mt-2 w-56 bg-gray-950 border border-gray-800 rounded-xl shadow-2xl p-1.5 z-50 text-left animate-fade-in divide-y divide-gray-850">
                  {/* User Summary Header */}
                  <div className="px-3 py-2 pb-2.5">
                    <p className="text-xs font-bold text-white truncate">
                      {session.role === "leader" 
                        ? (state.config.leaderName || "Líder") 
                        : (currentWorker?.name || "Desarrollador")}
                    </p>
                    <p className="text-[10px] text-gray-400 mt-0.5 truncate font-mono">
                      {session.role === "leader" 
                        ? "Líder de Proyecto" 
                        : `Desarrollador - @${currentWorker?.provider === "gitlab" ? currentWorker?.gitlabUsername : currentWorker?.githubUsername || "dev"}`}
                    </p>
                  </div>

                  {/* Navigation / Role options */}
                  <div className="py-1.5 space-y-1">
                    {session.role === "leader" ? (
                      <>
                        <button
                          onClick={() => {
                            setActiveTab("leader");
                            setIsProfileMenuOpen(false);
                          }}
                          className={`w-full text-left px-3 py-2 rounded-lg text-xs font-medium flex items-center gap-2 transition cursor-pointer ${
                            activeTab === "leader"
                              ? "bg-indigo-600/15 text-indigo-400 font-semibold"
                              : "text-gray-300 hover:bg-gray-900 hover:text-white"
                          }`}
                        >
                          <Briefcase className="w-3.5 h-3.5" />
                          <span>Panel Líder</span>
                        </button>
                        <button
                          onClick={() => {
                            setActiveTab("config");
                            setIsProfileMenuOpen(false);
                          }}
                          className={`w-full text-left px-3 py-2 rounded-lg text-xs font-medium flex items-center gap-2 transition cursor-pointer ${
                            activeTab === "config"
                              ? "bg-indigo-600/15 text-indigo-400 font-semibold"
                              : "text-gray-300 hover:bg-gray-900 hover:text-white"
                          }`}
                        >
                          <Settings className="w-3.5 h-3.5" />
                          <span>Ajustes</span>
                        </button>
                      </>
                    ) : (
                        <button
                          onClick={() => {
                            setActiveTab("config");
                            setIsProfileMenuOpen(false);
                          }}
                          className={`w-full text-left px-3 py-2 rounded-lg text-xs font-medium flex items-center gap-2 transition cursor-pointer ${
                            activeTab === "config"
                              ? "bg-indigo-600/15 text-indigo-400 font-semibold"
                              : "text-gray-300 hover:bg-gray-900 hover:text-white"
                          }`}
                        >
                          <Settings className="w-3.5 h-3.5" />
                          <span>Ajustes</span>
                        </button>
                    )}
                  </div>

                  {/* Actions / Logout section */}
                  <div className="pt-1.5">
                    <button
                      onClick={() => {
                        handleLogout();
                        setIsProfileMenuOpen(false);
                      }}
                      className="w-full text-left px-3 py-2 rounded-lg text-xs font-medium flex items-center gap-2 text-red-400 hover:bg-red-950/30 transition cursor-pointer"
                    >
                      <LogOut className="w-3.5 h-3.5" />
                      <span>Cerrar Sesión</span>
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      </header>

      {/* Main Body */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <AnimatePresence mode="wait">
          <motion.div
            key={activeTab}
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            transition={{ duration: 0.15 }}
          >
            {activeTab === "leader" && session.role === "leader" && (
              <LeaderDashboard
                tasks={state.tasks}
                workers={state.workers}
                logs={state.logs}
                config={state.config}
                messages={state.messages || []}
                onAssignTask={handleAssignTask}
                onCreatePR={handleCreatePR}
                onRefreshTrello={handleRefreshTrello}
                onInviteCollaborator={handleInviteCollaborator}
                onCreateTask={handleCreateTask}
                onSaveConfig={handleSaveConfig}
                onRefreshState={fetchState}
                onNavigateToConfig={() => setActiveTab("config")}
              />
            )}

            {activeTab === "worker" && (
              <WorkerDashboard
                tasks={state.tasks}
                workers={state.workers}
                config={state.config}
                messages={state.messages || []}
                onCommitSuccess={handleCommitSuccess}
                loggedInWorkerId={session.role === "worker" ? session.workerId : undefined}
                onRefreshState={fetchState}
              />
            )}

            {activeTab === "config" && session.role === "leader" && (
              <ConfigPanel
                config={state.config}
                onSave={handleSaveConfig}
              />
            )}
            
            {activeTab === "config" && session.role === "worker" && currentWorker && (
              <WorkerConfigPanel
                worker={currentWorker}
                onRefreshState={fetchState}
                onBack={() => setActiveTab("worker")}
              />
            )}
          </motion.div>
        </AnimatePresence>
      </main>

      {/* Visual Footer */}
      <footer className="h-10 bg-gray-900 border-t border-gray-850 px-6 flex items-center justify-between text-[10px] font-mono text-[#8b949e]">
        <div className="flex items-center gap-6">
          <div className="flex items-center gap-2">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500"></span>
            <span>AUTO-BRANCHING: ENABLED</span>
          </div>
          <div className="flex items-center gap-2 hidden sm:flex">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500"></span>
            <span>WEBHOOKS: ACTIVE</span>
          </div>
        </div>
        <div className="flex items-center gap-4">
          <span>NODE_ENV: production</span>
          <span className="hidden sm:inline">SESSION: 0xc42...a91</span>
        </div>
      </footer>
    </div>
  );
}
