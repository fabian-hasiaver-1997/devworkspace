import React, { useState, useEffect } from "react";
import { 
  FolderGit2, 
  GitBranch, 
  RefreshCw, 
  Copy, 
  Check, 
  ExternalLink, 
  Terminal, 
  Clock, 
  UserCheck, 
  ShieldCheck, 
  AlertCircle, 
  CheckCircle2, 
  ListTodo, 
  Kanban, 
  FileText, 
  Settings, 
  Sparkles, 
  Github, 
  Gitlab,
  X,
  Code2,
  Laptop
} from "lucide-react";
import { motion, AnimatePresence } from "motion/react";
import { AppConfig, IdeType, WorkerProfile } from "../types";
import { showSuccessAlert } from "../lib/sweetalert";
import { apiFetch } from "../lib/apiClient";

interface AssignedProjectData {
  id: string;
  name: string;
  description: string;
  status: "activo" | "en_desarrollo" | "completado" | "pausado";
  provider: "github" | "gitlab";
  owner: string;
  repo: string;
  cloneUrl: string;
  defaultBranch: string;
  priority: "alta" | "media" | "baja" | "urgente";
  createdAt: string;
  leaderName: string;
  documentationUrl?: string;
}

interface ProjectMetrics {
  pendingTasksCount: number;
  completedTasksCount: number;
  totalAssignedTasks: number;
}

interface DeveloperProjectHubProps {
  worker: WorkerProfile;
  config: AppConfig;
  favoriteIde?: IdeType;
  onNavigateToTasks?: () => void;
  onNavigateToKanban?: () => void;
}

export default function DeveloperProjectHub({
  worker,
  config,
  favoriteIde = "vscode",
  onNavigateToTasks,
  onNavigateToKanban
}: DeveloperProjectHubProps) {
  const [loading, setLoading] = useState<boolean>(true);
  const [projectData, setProjectData] = useState<AssignedProjectData | null>(null);
  const [metrics, setMetrics] = useState<ProjectMetrics>({
    pendingTasksCount: 0,
    completedTasksCount: 0,
    totalAssignedTasks: 0
  });

  const [showCloneModal, setShowCloneModal] = useState<boolean>(false);
  const [showConfigModal, setShowConfigModal] = useState<boolean>(false);
  const [copiedText, setCopiedText] = useState<string | null>(null);

  // Fetch project assignment specifically for this worker
  const fetchMyProject = async () => {
    setLoading(true);
    try {
      const res = await apiFetch(`/api/worker/my-project?workerId=${encodeURIComponent(worker.id)}`, {
        headers: { "x-worker-id": worker.id }
      });
      const data = await res.json();
      if (data.success && data.project) {
        setProjectData(data.project);
        if (data.metrics) {
          setMetrics(data.metrics);
        }
      } else {
        // Fallback safely to config active project
        fallbackProject();
      }
    } catch (err) {
      console.error("[DeveloperProjectHub] Error fetching assigned project:", err);
      fallbackProject();
    } finally {
      setLoading(false);
    }
  };

  const fallbackProject = () => {
    const activeProj = (config.projects || []).find(p => p.id === config.activeProjectId) || config.projects?.[0];
    const provider = activeProj?.provider || config.gitProvider || "github";
    const rawOwner = provider === "gitlab" ? config.gitlabOwner : config.githubOwner;
    const rawRepo = provider === "gitlab" ? config.gitlabRepo : config.githubRepo;
    const isLinked = !!(rawOwner && rawOwner.trim());

    const owner = activeProj?.owner || (isLinked ? rawOwner! : "sin-vincular");
    const repo = activeProj?.repo || (isLinked ? (rawRepo || "sin-repositorio") : "sin-repositorio");

    setProjectData({
      id: activeProj?.id || "proj-fallback",
      name: isLinked ? (activeProj?.name || "DevWorkspace Automator") : "Proyecto No Vinculado",
      description: isLinked 
        ? (activeProj?.description || "Proyecto asignado de desarrollo automatizado continuo.")
        : "Por favor solicita al Project Leader que vincule las cuentas de GitHub/GitLab y Trello en los Ajustes.",
      status: isLinked ? (activeProj?.status || "activo") : "pausado",
      provider,
      owner,
      repo,
      cloneUrl: isLinked ? `https://${provider === "gitlab" ? "gitlab.com" : "github.com"}/${owner}/${repo}.git` : "",
      defaultBranch: activeProj?.defaultBranch || "main",
      priority: activeProj?.priority || "media",
      createdAt: activeProj?.createdAt || new Date().toISOString(),
      leaderName: activeProj?.leaderName || config.leaderName || "Líder de Proyecto",
      documentationUrl: activeProj?.documentationUrl || ""
    });
  };

  useEffect(() => {
    if (worker?.id) {
      fetchMyProject();
    }
  }, [worker?.id, config.activeProjectId]);

  const handleCopy = (text: string, label: string) => {
    navigator.clipboard.writeText(text);
    setCopiedText(label);
    showSuccessAlert("Copiado al portapapeles", text);
    setTimeout(() => setCopiedText(null), 2000);
  };

  const getDeepLink = (ide: IdeType, cloneUrl: string) => {
    switch (ide) {
      case "vscode":
        return `vscode://vscode.git/clone?url=${encodeURIComponent(cloneUrl)}`;
      case "cursor":
        return `cursor://vscode.git/clone?url=${encodeURIComponent(cloneUrl)}`;
      case "webstorm":
        return `webstorm://clone?url=${encodeURIComponent(cloneUrl)}`;
      case "terminal":
        return `git clone ${cloneUrl}`;
    }
  };

  const getStatusBadge = (status?: string) => {
    switch (status) {
      case "activo":
      case "en_desarrollo":
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-emerald-500/10 text-emerald-400 border border-emerald-500/30 shrink-0">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse"></span>
            Activo
          </span>
        );
      case "completado":
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-blue-500/10 text-blue-400 border border-blue-500/30 shrink-0">
            <CheckCircle2 className="w-3.5 h-3.5" />
            Completado
          </span>
        );
      case "pausado":
      default:
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-amber-500/10 text-amber-400 border border-amber-500/30 shrink-0">
            <Clock className="w-3.5 h-3.5" />
            En Desarrollo
          </span>
        );
    }
  };

  const getPriorityBadge = (priority?: string) => {
    switch (priority) {
      case "urgente":
        return <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-rose-500/20 text-rose-300 border border-rose-500/40 uppercase tracking-wider">Urgente</span>;
      case "alta":
        return <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-amber-500/20 text-amber-300 border border-amber-500/40 uppercase tracking-wider">Prioridad Alta</span>;
      case "media":
        return <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-indigo-500/20 text-indigo-300 border border-indigo-500/40 uppercase tracking-wider">Prioridad Media</span>;
      case "baja":
      default:
        return <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-gray-500/20 text-gray-300 border border-gray-500/40 uppercase tracking-wider">Prioridad Baja</span>;
    }
  };

  if (loading) {
    return (
      <div className="bg-gray-900 border border-gray-800 rounded-2xl p-6 animate-pulse flex items-center justify-between">
        <div className="space-y-3 flex-1">
          <div className="h-4 bg-gray-800 rounded w-1/4"></div>
          <div className="h-6 bg-gray-800 rounded w-1/2"></div>
          <div className="h-3 bg-gray-800 rounded w-3/4"></div>
        </div>
      </div>
    );
  }

  if (!projectData) return null;

  return (
    <div className="bg-gray-900 border border-gray-800 rounded-2xl p-4 sm:p-6 space-y-5 shadow-xl relative overflow-hidden">
      {/* Background Accent Glow */}
      <div className="absolute top-0 right-0 w-64 h-64 bg-emerald-500/5 rounded-full blur-3xl pointer-events-none"></div>

      {/* Header Badge & Title */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-gray-800/80 pb-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="text-[11px] font-mono font-bold tracking-wider text-emerald-400 uppercase flex items-center gap-1.5">
              <FolderGit2 className="w-4 h-4 text-emerald-400" /> Mi Proyecto Actual
            </span>
            {getStatusBadge(projectData.status)}
            {getPriorityBadge(projectData.priority)}
          </div>
          <h2 className="text-lg sm:text-xl font-bold text-white tracking-tight flex items-center gap-2">
            {projectData.name}
          </h2>
          <p className="text-xs sm:text-sm text-gray-400 leading-relaxed max-w-3xl">
            {projectData.description}
          </p>
        </div>

        {/* Primary Action: Clonar Repositorio */}
        <div className="flex items-center gap-2 shrink-0 self-start sm:self-auto mt-2 sm:mt-0 w-full sm:w-auto">
          <button
            onClick={() => setShowCloneModal(true)}
            className="w-full sm:w-auto bg-emerald-600 hover:bg-emerald-500 text-white font-semibold text-xs sm:text-sm px-4 py-2.5 rounded-xl flex items-center justify-center gap-2 transition duration-200 shadow-lg shadow-emerald-950/50 cursor-pointer border border-emerald-500/30"
          >
            <Terminal className="w-4 h-4" />
            <span>Clonar Repositorio</span>
          </button>

          <button
            onClick={fetchMyProject}
            className="p-2.5 bg-gray-950 hover:bg-gray-800 text-gray-400 hover:text-white rounded-xl border border-gray-800 transition cursor-pointer shrink-0"
            title="Recargar información del proyecto"
          >
            <RefreshCw className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Key Project Information Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 bg-gray-950/60 p-3.5 rounded-xl border border-gray-800/60 text-xs">
        <div className="space-y-1">
          <span className="text-[10px] text-gray-500 uppercase tracking-wider block">Project Leader</span>
          <span className="text-gray-200 font-semibold flex items-center gap-1 truncate">
            <UserCheck className="w-3.5 h-3.5 text-indigo-400 shrink-0" />
            <span className="truncate">{projectData.leaderName}</span>
          </span>
        </div>

        <div className="space-y-1">
          <span className="text-[10px] text-gray-500 uppercase tracking-wider block">Repositorio</span>
          <span className="text-gray-200 font-semibold font-mono flex items-center gap-1 truncate">
            {projectData.provider === "gitlab" ? (
              <Gitlab className="w-3.5 h-3.5 text-orange-400 shrink-0" />
            ) : (
              <Github className="w-3.5 h-3.5 text-gray-400 shrink-0" />
            )}
            <span className="truncate">{projectData.owner}/{projectData.repo}</span>
          </span>
        </div>

        <div className="space-y-1">
          <span className="text-[10px] text-gray-500 uppercase tracking-wider block">Rama Asignada</span>
          <span className="text-emerald-400 font-semibold font-mono flex items-center gap-1 truncate">
            <GitBranch className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
            <span className="truncate">{projectData.defaultBranch}</span>
          </span>
        </div>

        <div className="space-y-1">
          <span className="text-[10px] text-gray-500 uppercase tracking-wider block">Fecha Asignación</span>
          <span className="text-gray-300 font-medium flex items-center gap-1 truncate">
            <Clock className="w-3.5 h-3.5 text-gray-400 shrink-0" />
            <span>{new Date(projectData.createdAt).toLocaleDateString("es-ES", { day: "2-digit", month: "short", year: "numeric" })}</span>
          </span>
        </div>

        <div className="space-y-1">
          <span className="text-[10px] text-gray-500 uppercase tracking-wider block">Tareas Pendientes</span>
          <span className="text-amber-400 font-bold flex items-center gap-1">
            <ListTodo className="w-3.5 h-3.5 text-amber-400 shrink-0" />
            <span>{metrics.pendingTasksCount}</span>
          </span>
        </div>

        <div className="space-y-1">
          <span className="text-[10px] text-gray-500 uppercase tracking-wider block">Tareas Completadas</span>
          <span className="text-emerald-400 font-bold flex items-center gap-1">
            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
            <span>{metrics.completedTasksCount}</span>
          </span>
        </div>
      </div>

      {/* Quick Navigation Action Bar */}
      <div className="flex items-center gap-2 flex-wrap pt-1">
        {onNavigateToTasks && (
          <button
            onClick={onNavigateToTasks}
            className="bg-gray-950 hover:bg-gray-800 border border-gray-800 text-gray-200 hover:text-white px-3 py-1.5 rounded-lg text-xs font-medium flex items-center gap-1.5 transition cursor-pointer"
          >
            <ListTodo className="w-3.5 h-3.5 text-indigo-400" />
            <span>Tareas del Proyecto ({metrics.totalAssignedTasks})</span>
          </button>
        )}

        <a
          href={`https://${projectData.provider === "gitlab" ? "gitlab.com" : "github.com"}/${projectData.owner}/${projectData.repo}`}
          target="_blank"
          rel="noopener noreferrer"
          className="bg-gray-950 hover:bg-gray-800 border border-gray-800 text-gray-200 hover:text-white px-3 py-1.5 rounded-lg text-xs font-medium flex items-center gap-1.5 transition"
        >
          <ExternalLink className="w-3.5 h-3.5 text-emerald-400" />
          <span>Ver Repositorio</span>
        </a>

        {onNavigateToKanban && (
          <button
            onClick={onNavigateToKanban}
            className="bg-gray-950 hover:bg-gray-800 border border-gray-800 text-gray-200 hover:text-white px-3 py-1.5 rounded-lg text-xs font-medium flex items-center gap-1.5 transition cursor-pointer"
          >
            <Kanban className="w-3.5 h-3.5 text-amber-400" />
            <span>Tablero Kanban</span>
          </button>
        )}

        {projectData.documentationUrl && (
          <a
            href={projectData.documentationUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="bg-gray-950 hover:bg-gray-800 border border-gray-800 text-gray-200 hover:text-white px-3 py-1.5 rounded-lg text-xs font-medium flex items-center gap-1.5 transition"
          >
            <FileText className="w-3.5 h-3.5 text-cyan-400" />
            <span>Documentación</span>
          </a>
        )}

        <button
          onClick={() => setShowConfigModal(true)}
          className="bg-gray-950 hover:bg-gray-800 border border-gray-800 text-gray-400 hover:text-white px-3 py-1.5 rounded-lg text-xs font-medium flex items-center gap-1.5 transition ml-auto cursor-pointer"
        >
          <Settings className="w-3.5 h-3.5 text-gray-400" />
          <span>Configuración (Solo Lectura)</span>
        </button>
      </div>

      {/* MODAL: Clonar Repositorio */}
      <AnimatePresence>
        {showCloneModal && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm">
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="bg-gray-900 border border-gray-800 rounded-2xl p-6 max-w-lg w-full space-y-5 shadow-2xl relative"
            >
              <div className="flex items-center justify-between border-b border-gray-800 pb-3">
                <div className="flex items-center gap-2">
                  <Terminal className="w-5 h-5 text-emerald-400" />
                  <h3 className="text-base font-bold text-white">Clonar Repositorio Asignado</h3>
                </div>
                <button
                  onClick={() => setShowCloneModal(false)}
                  className="p-1 rounded-lg text-gray-400 hover:text-white hover:bg-gray-800 transition cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="space-y-4">
                <div className="bg-gray-950 p-3 rounded-xl border border-gray-800 space-y-2">
                  <span className="text-xs font-semibold text-gray-400 uppercase tracking-wider block">
                    Comando de Clonación Git:
                  </span>
                  <div className="flex items-center justify-between gap-2 bg-gray-900 p-2.5 rounded-lg font-mono text-xs text-emerald-300 border border-gray-800 overflow-x-auto">
                    <span className="truncate select-all">git clone {projectData.cloneUrl}</span>
                    <button
                      onClick={() => handleCopy(`git clone ${projectData.cloneUrl}`, "clone_cmd")}
                      className="p-1.5 text-gray-400 hover:text-white bg-gray-800 hover:bg-gray-700 rounded-md transition shrink-0 cursor-pointer"
                      title="Copiar Comando"
                    >
                      {copiedText === "clone_cmd" ? <Check className="w-4 h-4 text-emerald-400" /> : <Copy className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                {/* Direct IDE Launch Options */}
                <div className="space-y-2">
                  <span className="text-xs font-semibold text-gray-400 uppercase tracking-wider block">
                    Abrir en IDE / Entorno de Desarrollo:
                  </span>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <a
                      href={getDeepLink("vscode", projectData.cloneUrl)}
                      className="p-3 bg-gray-950 hover:bg-indigo-950/40 border border-gray-800 hover:border-indigo-500/40 rounded-xl flex items-center gap-3 text-xs text-white transition group"
                    >
                      <Laptop className="w-4 h-4 text-indigo-400 shrink-0" />
                      <div>
                        <div className="font-semibold group-hover:text-indigo-300">VS Code</div>
                        <div className="text-[10px] text-gray-500">Clonar directamente</div>
                      </div>
                    </a>

                    <a
                      href={getDeepLink("cursor", projectData.cloneUrl)}
                      className="p-3 bg-gray-950 hover:bg-cyan-950/40 border border-gray-800 hover:border-cyan-500/40 rounded-xl flex items-center gap-3 text-xs text-white transition group"
                    >
                      <Sparkles className="w-4 h-4 text-cyan-400 shrink-0" />
                      <div>
                        <div className="font-semibold group-hover:text-cyan-300">Cursor AI</div>
                        <div className="text-[10px] text-gray-500">Clonar directamente</div>
                      </div>
                    </a>

                    <a
                      href={getDeepLink("webstorm", projectData.cloneUrl)}
                      className="p-3 bg-gray-950 hover:bg-amber-950/40 border border-gray-800 hover:border-amber-500/40 rounded-xl flex items-center gap-3 text-xs text-white transition group"
                    >
                      <Code2 className="w-4 h-4 text-amber-400 shrink-0" />
                      <div>
                        <div className="font-semibold group-hover:text-amber-300">WebStorm</div>
                        <div className="text-[10px] text-gray-500">Clonar en JetBrains</div>
                      </div>
                    </a>

                    <a
                      href={`https://${projectData.provider === "gitlab" ? "gitlab.com" : "github.com"}/${projectData.owner}/${projectData.repo}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="p-3 bg-gray-950 hover:bg-gray-800 border border-gray-800 rounded-xl flex items-center gap-3 text-xs text-white transition group"
                    >
                      <ExternalLink className="w-4 h-4 text-emerald-400 shrink-0" />
                      <div>
                        <div className="font-semibold group-hover:text-emerald-300">Web Repository</div>
                        <div className="text-[10px] text-gray-500">Navegar en la web</div>
                      </div>
                    </a>
                  </div>
                </div>

                <div className="text-[11px] text-gray-500 bg-gray-950/40 p-2.5 rounded-lg border border-gray-800/40 flex items-start gap-2">
                  <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                  <span>Seguridad Verificada: Solo tienes acceso para clonar el repositorio oficialmente asignado por tu Project Leader.</span>
                </div>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* MODAL: Configuración del Proyecto (Solo Lectura) */}
      <AnimatePresence>
        {showConfigModal && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm">
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="bg-gray-900 border border-gray-800 rounded-2xl p-6 max-w-lg w-full space-y-4 shadow-2xl relative"
            >
              <div className="flex items-center justify-between border-b border-gray-800 pb-3">
                <div className="flex items-center gap-2">
                  <Settings className="w-5 h-5 text-indigo-400" />
                  <h3 className="text-base font-bold text-white">Configuración del Proyecto</h3>
                </div>
                <span className="text-[10px] font-mono font-bold bg-indigo-500/20 text-indigo-300 px-2 py-0.5 rounded border border-indigo-500/30">
                  Solo Lectura
                </span>
                <button
                  onClick={() => setShowConfigModal(false)}
                  className="p-1 rounded-lg text-gray-400 hover:text-white hover:bg-gray-800 transition cursor-pointer ml-2"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="space-y-3 text-xs">
                <div className="grid grid-cols-2 gap-3">
                  <div className="bg-gray-950 p-2.5 rounded-xl border border-gray-800 space-y-1">
                    <span className="text-[10px] text-gray-500 uppercase tracking-wider block">ID de Proyecto</span>
                    <span className="font-mono text-gray-200 select-all">{projectData.id}</span>
                  </div>

                  <div className="bg-gray-950 p-2.5 rounded-xl border border-gray-800 space-y-1">
                    <span className="text-[10px] text-gray-500 uppercase tracking-wider block">Proveedor Git</span>
                    <span className="font-semibold text-emerald-400 uppercase">{projectData.provider}</span>
                  </div>

                  <div className="bg-gray-950 p-2.5 rounded-xl border border-gray-800 space-y-1">
                    <span className="text-[10px] text-gray-500 uppercase tracking-wider block">Organización / Owner</span>
                    <span className="font-mono text-gray-200 select-all">{projectData.owner}</span>
                  </div>

                  <div className="bg-gray-950 p-2.5 rounded-xl border border-gray-800 space-y-1">
                    <span className="text-[10px] text-gray-500 uppercase tracking-wider block">Nombre Repositorio</span>
                    <span className="font-mono text-gray-200 select-all">{projectData.repo}</span>
                  </div>

                  <div className="bg-gray-950 p-2.5 rounded-xl border border-gray-800 space-y-1 col-span-2">
                    <span className="text-[10px] text-gray-500 uppercase tracking-wider block">URL Clon de Git</span>
                    <span className="font-mono text-emerald-300 select-all break-all">{projectData.cloneUrl}</span>
                  </div>
                </div>

                <p className="text-[11px] text-gray-500 italic pt-2">
                  Nota: Las modificaciones de la configuración general del proyecto sólo pueden ser realizadas por el Project Leader.
                </p>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
