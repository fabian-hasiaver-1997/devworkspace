import React from "react";
import { 
  AlertTriangle, 
  ArrowRight, 
  TrendingUp, 
  CheckCircle, 
  Search, 
  X, 
  CheckSquare,
  Users,
  GitPullRequest,
  ExternalLink,
  Code,
  Calendar,
  Layers,
  Clock
} from "lucide-react";
import { Task, WorkerProfile, AppConfig, ChatMessage } from "../types";
import LeaderNotificationsZone from "./LeaderNotificationsZone";

interface LeaderSummaryZoneProps {
  tasks: Task[];
  workers: WorkerProfile[];
  config: AppConfig;
  todoTasks: Task[];
  inProgressTasks: Task[];
  doneTasks: Task[];
  attentionCount: number;
  unapprovedWorkers: WorkerProfile[];
  explicitlyBlockedTasks: Task[];
  pendingPrTasks: Task[];
  unassignedTodoTasks: Task[];
  totalTasksCount: number;
  doneTasksCount: number;
  inProgressTasksCount: number;
  aiPredictions: any;
  dailyObjectives: Record<string, boolean>;
  onToggleObjective: (key: string) => void;
  setLeaderActiveZone: (zone: any) => void;
  messages: ChatMessage[];
  
  // Kanban props
  taskSearchQuery: string;
  setTaskSearchQuery: (q: string) => void;
  showCreateTask: boolean;
  setShowCreateTask: (show: boolean) => void;
  handleCreateTaskSubmit: (e: React.FormEvent) => void;
  newTaskTitle: string;
  setNewTaskTitle: (t: string) => void;
  newTaskDesc: string;
  setNewTaskDesc: (d: string) => void;
  selectedTaskForAssign: Task | null;
  setSelectedTaskForAssign: (t: Task | null) => void;
  assigneeId: string;
  setAssigneeId: (id: string) => void;
  handleAssignTask: () => void;
  processingId: string | null;
  handleCreatePR: (taskId: string) => void;
  isGitLab: boolean;
  gitOwner: string;
  gitRepo: string;
}

export default function LeaderSummaryZone({
  tasks,
  workers,
  config,
  todoTasks,
  inProgressTasks,
  doneTasks,
  attentionCount,
  unapprovedWorkers,
  explicitlyBlockedTasks,
  pendingPrTasks,
  unassignedTodoTasks,
  totalTasksCount,
  doneTasksCount,
  inProgressTasksCount,
  aiPredictions,
  dailyObjectives,
  onToggleObjective,
  setLeaderActiveZone,
  messages,
  taskSearchQuery,
  setTaskSearchQuery,
  showCreateTask,
  setShowCreateTask,
  handleCreateTaskSubmit,
  newTaskTitle,
  setNewTaskTitle,
  newTaskDesc,
  setNewTaskDesc,
  selectedTaskForAssign,
  setSelectedTaskForAssign,
  assigneeId,
  setAssigneeId,
  handleAssignTask,
  processingId,
  handleCreatePR,
  isGitLab,
  gitOwner,
  gitRepo
}: LeaderSummaryZoneProps) {
  return (
    <div className="space-y-6">
      {/* Atención Requerida Widget (Mejora 17) */}
      {attentionCount > 0 && (
        <div className="bg-gradient-to-r from-amber-950/45 to-orange-950/20 border border-orange-900/40 rounded-2xl p-4.5 flex flex-col md:flex-row items-start md:items-center justify-between gap-4 shadow-lg shadow-orange-950/10">
          <div className="space-y-1">
            <span className="text-[10px] font-bold text-orange-400 uppercase tracking-widest flex items-center gap-1 font-mono">
              <AlertTriangle className="w-3.5 h-3.5" /> ATENCIÓN REQUERIDA ({attentionCount})
            </span>
            <h4 className="text-sm font-semibold text-white">Elementos Críticos Esperando Tu Acción</h4>
            <div className="flex flex-wrap gap-2 text-[10px] text-gray-400 mt-1.5">
              {unapprovedWorkers.length > 0 && (
                <span className="bg-orange-950/60 border border-orange-900/30 px-2 py-0.5 rounded text-orange-300 font-mono">
                  ⚠️ {unapprovedWorkers.length} Colaboradores sin Autorizar
                </span>
              )}
              {explicitlyBlockedTasks.length > 0 && (
                <span className="bg-red-950/60 border border-red-900/30 px-2 py-0.5 rounded text-red-350 font-mono">
                  🚨 {explicitlyBlockedTasks.length} Tareas Bloqueadas
                </span>
              )}
              {pendingPrTasks.length > 0 && (
                <span className="bg-indigo-950/60 border border-indigo-900/30 px-2 py-0.5 rounded text-indigo-300 font-mono">
                  ⚓ {pendingPrTasks.length} PRs listos para revisión
                </span>
              )}
              {unassignedTodoTasks.length > 0 && (
                <span className="bg-gray-950/80 border border-gray-800 px-2 py-0.5 rounded text-gray-400 font-mono">
                  📋 {unassignedTodoTasks.length} Tareas sin Desarrollador
                </span>
              )}
            </div>
          </div>
          <button
            onClick={() => setLeaderActiveZone("alertas")}
            className="bg-orange-600 hover:bg-orange-500 text-white font-semibold text-xs py-1.5 px-3 rounded-lg transition shrink-0 shadow shadow-orange-950/30 cursor-pointer flex items-center gap-1 font-sans"
          >
            Resolver Ahora <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        {/* IA Sprint Analytics & Prediction Card (Mejora 18 & 1) */}
        <div className="bg-gray-900 border border-gray-800 p-5 rounded-2xl flex flex-col justify-between space-y-4 shadow-xl">
          <div className="space-y-1.5">
            <span className="text-[10px] font-bold text-indigo-400 uppercase tracking-widest flex items-center gap-1.5 font-mono">
              <TrendingUp className="w-3.5 h-3.5" /> Predicción Agile Inteligente
            </span>
            <h4 className="text-sm font-semibold text-white">Análisis Predictivo de Sprint y Entregas</h4>
            <p className="text-[11px] text-gray-450 leading-relaxed font-sans">
              Nuestra IA analiza la carga del equipo, la velocidad histórica de resolución y el estado de los commits para estimar la probabilidad de éxito.
            </p>
          </div>

          <div className="grid grid-cols-3 gap-3 bg-gray-950/60 p-3 rounded-xl border border-gray-850/80">
            <div className="text-center space-y-1">
              <span className="text-[9px] text-gray-500 uppercase font-bold block font-mono">Probabilidad</span>
              <span className="text-base font-extrabold text-emerald-400 font-mono">
                {aiPredictions?.onTimeProbability ?? (totalTasksCount === 0 ? 100 : Math.round(((doneTasksCount + inProgressTasksCount * 0.5) / (totalTasksCount || 1)) * 100))}%
              </span>
            </div>
            <div className="text-center space-y-1 border-x border-gray-850/80">
              <span className="text-[9px] text-gray-500 uppercase font-bold block font-mono">Riesgo Retraso</span>
              <span className={`text-xs font-extrabold font-mono block uppercase ${
                (aiPredictions?.delayRisk || "Bajo") === "Alto" ? "text-red-400" : ((aiPredictions?.delayRisk || "Bajo") === "Medio" ? "text-amber-400" : "text-emerald-400")
              }`}>
                {aiPredictions?.delayRisk || (explicitlyBlockedTasks.length > 0 ? "Alto" : "Bajo")}
              </span>
            </div>
            <div className="text-center space-y-1">
              <span className="text-[9px] text-gray-500 uppercase font-bold block font-mono">Meta Entrega</span>
              <span className="text-[10px] font-bold text-indigo-300 font-mono block">
                {aiPredictions?.estimatedCompletionDate || new Date(Date.now() + 10 * 24 * 60 * 60 * 1000).toISOString().split('T')[0]}
              </span>
            </div>
          </div>
          
          <div className="text-[10px] text-gray-500 flex items-center justify-between border-t border-gray-850 pt-2.5">
            <span className="flex items-center gap-1">
              Nivel de Riesgo General: <strong className={`font-semibold font-mono uppercase ${
                (aiPredictions?.riskLevel || "Bajo") === "Alto" ? "text-red-400" : "text-gray-400"
              }`}>{aiPredictions?.riskLevel || "Bajo"}</strong>
            </span>
            <button 
              onClick={() => setLeaderActiveZone("metricas")}
              className="text-indigo-400 hover:underline cursor-pointer flex items-center gap-0.5"
            >
              Ver Agilist Report →
            </button>
          </div>
        </div>

        {/* Objetivos Diarios Checklist (Mejora 14) */}
        <div className="bg-gray-900 border border-gray-800 p-5 rounded-2xl flex flex-col justify-between space-y-3.5 shadow-xl">
          <div className="space-y-1">
            <span className="text-[10px] font-bold text-emerald-400 uppercase tracking-widest flex items-center gap-1.5 font-mono">
              <CheckCircle className="w-3.5 h-3.5" /> Objetivos Diarios del Líder
            </span>
            <h4 className="text-sm font-semibold text-white">Seguimiento Dinámico de Tareas Clave</h4>
          </div>

          <div className="space-y-2 flex-1">
            {[
              { key: "sync", label: "Sincronizar el tablero con Trello", checked: dailyObjectives.sync || doneTasksCount > 0, required: "Manual o auto-check al tener tareas" },
              { key: "assign", label: "Asignar desarrollador a tareas To Do", checked: dailyObjectives.assign || unassignedTodoTasks.length === 0, required: "Completado si no hay pendientes" },
              { key: "approve", label: "Aprobar solicitudes de colaboradores", checked: dailyObjectives.approve || unapprovedWorkers.length === 0, required: "Completado si todos están autorizados" },
              { key: "pr", label: "Revisar y procesar Pull Requests", checked: dailyObjectives.pr || pendingPrTasks.length === 0, required: "Completado si no hay PRs en espera" }
            ].map(obj => (
              <div 
                key={obj.key} 
                onClick={() => onToggleObjective(obj.key)}
                className="flex items-start gap-2.5 p-2 bg-gray-950/40 hover:bg-gray-950/75 border border-gray-850/60 rounded-xl transition cursor-pointer"
              >
                <input 
                  type="checkbox" 
                  checked={obj.checked}
                  onChange={() => {}} // Handled on container click
                  className="mt-0.5 accent-indigo-500 cursor-pointer w-3.5 h-3.5 rounded"
                />
                <div className="space-y-0.5">
                  <p className={`text-xs font-medium ${obj.checked ? "text-gray-500 line-through" : "text-gray-300"}`}>
                    {obj.label}
                  </p>
                  <p className="text-[9px] text-gray-550 font-mono">{obj.required}</p>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Centro de Notificaciones en Tiempo Real */}
        <div className="bg-gray-900 border border-gray-800 p-5 rounded-2xl flex flex-col justify-between shadow-xl min-h-[250px] lg:min-h-0">
          <LeaderNotificationsZone tasks={tasks} messages={messages} />
        </div>
      </div>

      {/* Kanban Board Container & Controls */}
      <div className="space-y-6">
        {/* Controls Panel & Board Header */}
        <div className="bg-gray-900 border border-gray-800 rounded-2xl p-4 sm:p-5 flex flex-col md:flex-row items-stretch md:items-center justify-between gap-4">
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2">
              <span className="w-2 h-2 rounded-full bg-indigo-500 animate-pulse"></span>
              <h3 className="text-xs font-bold text-white uppercase tracking-wider font-mono">Gestión de Tareas e Integraciones</h3>
            </div>
            <p className="text-[11px] text-gray-400 mt-0.5">
              Busca, filtra y automatiza tarjetas del tablero de Trello vinculado al repositorio de GitHub.
            </p>
          </div>

          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
            {/* Search Bar */}
            <div className="relative flex-1 sm:w-64">
              <Search className="absolute left-3 top-2.5 w-3.5 h-3.5 text-gray-500" />
              <input
                type="text"
                placeholder="Buscar por título, dev, rama..."
                value={taskSearchQuery}
                onChange={(e) => setTaskSearchQuery(e.target.value)}
                className="w-full bg-gray-950 border border-gray-850 focus:border-indigo-500 text-xs text-white placeholder-gray-650 rounded-xl pl-9 pr-8 py-2 focus:outline-none font-sans"
              />
              {taskSearchQuery && (
                <button
                  onClick={() => setTaskSearchQuery("")}
                  className="absolute right-2.5 top-2.5 text-gray-500 hover:text-gray-350 transition"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            {taskSearchQuery && (
              <button
                onClick={() => setTaskSearchQuery("")}
                className="text-[10px] text-indigo-400 hover:text-indigo-300 font-mono font-semibold px-2.5 py-1.5 rounded-lg bg-indigo-950/40 border border-indigo-900/40 uppercase cursor-pointer"
              >
                Limpiar Filtros
              </button>
            )}
          </div>
        </div>

        {/* Task columns grid */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* TO DO Column */}
          <div className="bg-gray-950/40 rounded-2xl border border-gray-800 p-4 flex flex-col h-[400px] space-y-4">
            <div className="flex items-center justify-between border-b border-gray-800/80 pb-3 flex-shrink-0">
              <span className="text-sm font-semibold text-gray-300 flex items-center gap-2">
                <span className="w-2 h-2 rounded-full bg-blue-500 inline-block"></span>
                Por Asignar (To Do)
              </span>
              <span className="bg-blue-950 text-blue-400 text-xs px-2.5 py-0.5 rounded-full border border-blue-900/50 font-semibold font-mono">
                {todoTasks.length}
              </span>
            </div>

            {/* Inline Create Task trigger */}
            <div className="flex-shrink-0">
              {!showCreateTask ? (
                <button
                  onClick={() => setShowCreateTask(true)}
                  className="w-full py-2 bg-gray-900/50 hover:bg-gray-900 border border-dashed border-gray-800 hover:border-gray-700 text-xs text-gray-400 hover:text-white rounded-xl transition duration-150 flex items-center justify-center gap-1.5 cursor-pointer font-medium font-sans"
                >
                  + Crear Nueva Tarea (Trello)
                </button>
              ) : (
                <form onSubmit={handleCreateTaskSubmit} className="bg-gray-900 border border-gray-800 rounded-xl p-4 space-y-3 shadow-lg shadow-black/40">
                  <div className="flex items-center justify-between pb-1">
                    <span className="text-[10px] font-bold text-gray-400 uppercase tracking-wider">Nueva Tarea</span>
                    <button
                      type="button"
                      onClick={() => setShowCreateTask(false)}
                      className="text-[10px] text-gray-500 hover:text-gray-300 font-mono"
                    >
                      Cancelar
                    </button>
                  </div>
                  <div className="space-y-1">
                    <input
                      type="text"
                      required
                      placeholder="Título de la tarjeta"
                      value={newTaskTitle}
                      onChange={(e) => setNewTaskTitle(e.target.value)}
                      className="w-full bg-gray-950 border border-gray-800 focus:border-indigo-500 rounded-lg p-2 text-xs text-white placeholder-gray-600 focus:outline-none"
                    />
                  </div>
                  <div className="space-y-1">
                    <textarea
                      placeholder="Descripción detallada"
                      rows={2}
                      value={newTaskDesc}
                      onChange={(e) => setNewTaskDesc(e.target.value)}
                      className="w-full bg-gray-950 border border-gray-800 focus:border-indigo-500 rounded-lg p-2 text-xs text-white placeholder-gray-600 focus:outline-none resize-none"
                    ></textarea>
                  </div>
                  <button
                    type="submit"
                    className="w-full py-1.5 bg-indigo-650 hover:bg-indigo-600 text-white font-semibold text-xs rounded-lg transition"
                  >
                    Asignar y Crear
                  </button>
                </form>
              )}
            </div>

            {/* Tasks list */}
            <div className="flex-1 overflow-y-auto space-y-3 pr-1">
              {todoTasks.length === 0 ? (
                <div className="h-full flex items-center justify-center text-center text-xs text-gray-600 italic">
                  No hay tareas pendientes por asignar.
                </div>
              ) : (
                todoTasks.map(task => {
                  const isProcessing = processingId === task.id;
                  return (
                    <div key={task.id} className="bg-gray-900/85 border border-gray-850 p-3.5 rounded-xl space-y-3 hover:border-gray-750 transition shadow-sm">
                      <div className="space-y-1">
                        <div className="flex items-center justify-between">
                          <span className="text-[9px] font-mono font-bold text-indigo-400">ID: {task.id.slice(-6).toUpperCase()}</span>
                          {task.githubPrNumber && (
                            <span className="text-[8.5px] font-bold px-1.5 py-0.5 rounded bg-indigo-950 text-indigo-300 border border-indigo-900/40">
                              PR ABIERTO
                            </span>
                          )}
                        </div>
                        <h4 className="text-xs font-semibold text-white leading-snug">{task.title}</h4>
                        <p className="text-[10px] text-gray-500 line-clamp-2 leading-relaxed">{task.description || "Sin descripción."}</p>
                      </div>

                      {selectedTaskForAssign?.id === task.id ? (
                        <div className="space-y-2 bg-gray-950 p-2.5 rounded-lg border border-gray-800">
                          <span className="text-[9px] text-indigo-400 font-bold block">ELEGIR DESARROLLADOR</span>
                          <select
                            value={assigneeId}
                            onChange={(e) => setAssigneeId(e.target.value)}
                            className="w-full bg-gray-900 border border-gray-800 text-xs text-white p-1 rounded focus:outline-none"
                          >
                            <option value="">-- Seleccionar --</option>
                            {workers.filter(w => w.isApproved).map(w => (
                              <option key={w.id} value={w.id}>{w.name} ({w.specialty || "Fullstack"})</option>
                            ))}
                          </select>
                          <div className="flex gap-1.5">
                            <button
                              onClick={handleAssignTask}
                              disabled={!assigneeId || isProcessing}
                              className="flex-1 py-1 bg-indigo-650 hover:bg-indigo-600 disabled:bg-gray-850 text-white font-bold text-[9.5px] rounded transition uppercase font-mono"
                            >
                              Asignar
                            </button>
                            <button
                              onClick={() => setSelectedTaskForAssign(null)}
                              className="px-2 py-1 bg-gray-850 hover:bg-gray-800 text-gray-400 text-[9.5px] rounded transition font-mono"
                            >
                              X
                            </button>
                          </div>
                        </div>
                      ) : (
                        <button
                          onClick={() => {
                            setSelectedTaskForAssign(task);
                            setAssigneeId(task.assigneeId || workers.filter(w => w.isApproved)[0]?.id || "");
                          }}
                          className="w-full py-1.5 bg-indigo-950/40 hover:bg-indigo-900/30 text-indigo-400 border border-indigo-900/50 text-[10px] font-bold uppercase tracking-wide rounded-lg transition flex items-center justify-center gap-1 cursor-pointer font-mono"
                        >
                          <Users className="w-3.5 h-3.5" /> Asignar Tarea
                        </button>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          </div>

          {/* IN PROGRESS Column */}
          <div className="bg-gray-950/40 rounded-2xl border border-gray-800 p-4 flex flex-col h-[400px] space-y-4">
            <div className="flex items-center justify-between border-b border-gray-800/80 pb-3 flex-shrink-0">
              <span className="text-sm font-semibold text-gray-300 flex items-center gap-2">
                <span className="w-2 h-2 rounded-full bg-amber-500 inline-block"></span>
                En Progreso (In Progress)
              </span>
              <span className="bg-amber-950 text-amber-400 text-xs px-2.5 py-0.5 rounded-full border border-amber-900/50 font-semibold font-mono">
                {inProgressTasks.length}
              </span>
            </div>

            <div className="flex-1 overflow-y-auto space-y-3 pr-1">
              {inProgressTasks.length === 0 ? (
                <div className="h-full flex items-center justify-center text-center text-xs text-gray-600 italic">
                  No hay tareas en desarrollo activo actualmente.
                </div>
              ) : (
                inProgressTasks.map(task => {
                  const dev = workers.find(w => w.id === task.assigneeId);
                  const isProcessing = processingId === task.id;
                  const isBlocked = task.title.toLowerCase().includes("bloqueado") || task.title.toLowerCase().includes("blocked");
                  return (
                    <div key={task.id} className={`bg-gray-900 border ${isBlocked ? 'border-red-900/40 bg-red-950/10' : 'border-gray-850'} p-3.5 rounded-xl space-y-3 hover:border-gray-750 transition shadow-sm`}>
                      <div className="space-y-1">
                        <div className="flex items-center justify-between">
                          <span className="text-[9px] font-mono font-bold text-indigo-400">ID: {task.id.slice(-6).toUpperCase()}</span>
                          <span className="text-[9px] font-bold px-1.5 py-0.5 rounded bg-amber-950/60 text-amber-450 border border-amber-900/30">
                            {isBlocked ? "⚠️ BLOQUEADO" : "DESARROLLANDO"}
                          </span>
                        </div>
                        <h4 className="text-xs font-semibold text-white leading-snug">{task.title}</h4>
                        {task.branchName && (
                          <div className="text-[9.5px] font-mono text-indigo-300 bg-gray-950 px-2 py-1 rounded border border-gray-850 truncate">
                            git branch: {task.branchName}
                          </div>
                        )}
                        <p className="text-[10px] text-gray-500 line-clamp-2 leading-relaxed">{task.description || "Sin descripción."}</p>
                      </div>

                      <div className="flex items-center justify-between border-t border-gray-850 pt-2.5 gap-2.5">
                        <div className="space-y-0.5 min-w-0">
                          <span className="text-[8.5px] text-gray-500 uppercase block font-bold tracking-wider">Dev</span>
                          <span className="text-[10.5px] font-semibold text-gray-300 truncate block">{dev ? dev.name : "Desconocido"}</span>
                        </div>

                        {task.githubPrNumber ? (
                          <a
                            href={isGitLab 
                              ? `https://gitlab.com/${gitOwner}/${gitRepo}/-/merge_requests/${task.githubPrNumber}`
                              : `https://github.com/${gitOwner}/${gitRepo}/pull/${task.githubPrNumber}`
                            }
                            target="_blank"
                            rel="noreferrer"
                            className="bg-indigo-950/60 text-indigo-300 hover:text-white border border-indigo-900/50 hover:bg-indigo-600/30 font-bold text-[9.5px] uppercase font-mono px-2.5 py-1.5 rounded-lg transition shrink-0 flex items-center gap-1"
                          >
                            PR #{task.githubPrNumber} <ExternalLink className="w-3 h-3" />
                          </a>
                        ) : (
                          <button
                            onClick={() => handleCreatePR(task.id)}
                            disabled={isProcessing}
                            className="bg-indigo-600 hover:bg-indigo-550 disabled:bg-gray-850 text-white font-bold text-[9.5px] uppercase font-mono px-2.5 py-1.5 rounded-lg transition shrink-0 flex items-center gap-1 cursor-pointer"
                          >
                            {isProcessing ? <Clock className="w-3 h-3 animate-spin" /> : <GitPullRequest className="w-3.5 h-3.5" />}
                            Crear PR
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>

          {/* DONE Column */}
          <div className="bg-gray-950/40 rounded-2xl border border-gray-800 p-4 flex flex-col h-[400px] space-y-4">
            <div className="flex items-center justify-between border-b border-gray-800/80 pb-3 flex-shrink-0">
              <span className="text-sm font-semibold text-gray-300 flex items-center gap-2">
                <span className="w-2 h-2 rounded-full bg-emerald-500 inline-block"></span>
                Terminadas (Done)
              </span>
              <span className="bg-emerald-950 text-emerald-400 text-xs px-2.5 py-0.5 rounded-full border border-emerald-900/50 font-semibold font-mono">
                {doneTasks.length}
              </span>
            </div>

            <div className="flex-1 overflow-y-auto space-y-3 pr-1">
              {doneTasks.length === 0 ? (
                <div className="h-full flex items-center justify-center text-center text-xs text-gray-600 italic">
                  No hay tareas finalizadas en este tablero.
                </div>
              ) : (
                doneTasks.map(task => {
                  const dev = workers.find(w => w.id === task.assigneeId);
                  return (
                    <div key={task.id} className="bg-gray-900/80 border border-gray-850 p-3.5 rounded-xl space-y-3 hover:border-gray-750 transition shadow-sm">
                      <div className="space-y-1">
                        <div className="flex items-center justify-between">
                          <span className="text-[9px] font-mono font-bold text-indigo-400">ID: {task.id.slice(-6).toUpperCase()}</span>
                          <span className="text-[9px] font-bold px-1.5 py-0.5 rounded bg-emerald-950/65 text-emerald-400 border border-emerald-900/30">
                            COMPLETO
                          </span>
                        </div>
                        <h4 className="text-xs font-semibold text-white leading-snug line-through text-gray-400">{task.title}</h4>
                        <p className="text-[10px] text-gray-500 line-clamp-1 leading-relaxed">{task.description || "Sin descripción."}</p>
                      </div>

                      <div className="flex items-center justify-between border-t border-gray-850 pt-2 gap-2">
                        <div className="space-y-0.5">
                          <span className="text-[8px] text-gray-550 uppercase block font-bold tracking-wider">Desarrollador</span>
                          <span className="text-[10px] font-semibold text-gray-400 truncate block">{dev ? dev.name : "Desconocido"}</span>
                        </div>

                        {task.githubPrNumber && (
                          <a
                            href={isGitLab 
                              ? `https://gitlab.com/${gitOwner}/${gitRepo}/-/merge_requests/${task.githubPrNumber}`
                              : `https://github.com/${gitOwner}/${gitRepo}/pull/${task.githubPrNumber}`
                            }
                            target="_blank"
                            rel="noreferrer"
                            className="bg-emerald-950/40 text-emerald-400 hover:text-white border border-emerald-900/30 font-bold text-[9px] uppercase font-mono px-2 py-1 rounded transition shrink-0 flex items-center gap-0.5"
                          >
                            PR #{task.githubPrNumber} ✓
                          </a>
                        )}
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
