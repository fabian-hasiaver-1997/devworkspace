import React from "react";
import { 
  AlertTriangle, 
  AlertCircle, 
  Layers, 
  CheckSquare, 
  GitPullRequest, 
  ExternalLink, 
  Users 
} from "lucide-react";
import { Task, WorkerProfile, AppConfig } from "../types";

interface LeaderAlertsZoneProps {
  tasks: Task[];
  workers: WorkerProfile[];
  config: AppConfig;
  detectedAlerts: any[];
  unapprovedWorkers: WorkerProfile[];
  unassignedTodoTasks: Task[];
  pendingPrTasks: Task[];
  explicitlyBlockedTasks: Task[];
  handleApproveWorker: (workerId: string, approve: boolean) => void;
  setSelectedTaskForAssign: (t: Task | null) => void;
  setAssigneeId: (id: string) => void;
  isGitLab: boolean;
  gitOwner: string;
  gitRepo: string;
}

export default function LeaderAlertsZone({
  tasks,
  workers,
  config,
  detectedAlerts,
  unapprovedWorkers,
  unassignedTodoTasks,
  pendingPrTasks,
  explicitlyBlockedTasks,
  handleApproveWorker,
  setSelectedTaskForAssign,
  setAssigneeId,
  isGitLab,
  gitOwner,
  gitRepo
}: LeaderAlertsZoneProps) {
  return (
    <div className="space-y-6">
      {/* Alert Center (Mejora 2) */}
      <div className="bg-gray-900 border border-gray-800 p-5 rounded-2xl space-y-4 shadow-xl">
        <div className="flex items-center justify-between border-b border-gray-850 pb-3">
          <div className="space-y-0.5">
            <h3 className="text-sm font-semibold text-white flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-amber-400" /> Centro de Alertas del Proyecto
            </h3>
            <p className="text-[11px] text-gray-400">Alertas del estado de las integraciones y bloqueos en tiempo real.</p>
          </div>
          <span className="text-[10px] bg-amber-950/50 border border-amber-900/50 text-amber-400 px-2.5 py-0.5 rounded-full font-bold font-mono tracking-wide">
            MONITOR ACTIVO
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {detectedAlerts.map(alert => (
            <div 
              key={alert.id}
              className={`p-3.5 rounded-xl border flex gap-3.5 ${
                alert.severity === "high" 
                  ? "bg-red-950/15 border-red-900/40 text-red-300"
                  : (alert.severity === "medium" ? "bg-amber-950/15 border-amber-900/40 text-amber-300" : "bg-gray-950/50 border-gray-850 text-gray-300")
              }`}
            >
              <div className={`p-2 rounded-lg ${
                alert.severity === "high" ? "bg-red-950 text-red-400" : (alert.severity === "medium" ? "bg-amber-950 text-amber-400" : "bg-indigo-950 text-indigo-400")
              } shrink-0 h-fit`}>
                <AlertCircle className="w-4 h-4" />
              </div>
              <div className="space-y-1 min-w-0 flex-1">
                <div className="flex items-center justify-between">
                  <h4 className="text-xs font-bold font-sans text-white truncate">{alert.title}</h4>
                  <span className="text-[9px] text-gray-500 font-mono shrink-0 ml-2">{alert.date}</span>
                </div>
                <p className="text-[11px] text-gray-400 leading-relaxed font-sans">{alert.desc}</p>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Pending Decisions (Mejora 15) */}
      <div className="bg-gray-900 border border-gray-800 p-5 rounded-2xl space-y-4 shadow-xl">
        <div className="border-b border-gray-850 pb-3">
          <h3 className="text-sm font-semibold text-white flex items-center gap-2">
            <Layers className="w-4 h-4 text-indigo-400" /> Decisiones y Aprobaciones Pendientes
          </h3>
          <p className="text-[11px] text-gray-400">Acciones inmediatas para desbloquear el flujo de desarrollo del equipo.</p>
        </div>

        <div className="space-y-3">
          {unapprovedWorkers.length === 0 && unassignedTodoTasks.length === 0 && pendingPrTasks.length === 0 ? (
            <div className="bg-gray-950/50 p-6 rounded-xl border border-gray-850 text-center text-xs text-gray-550 font-sans">
              🟢 ¡No hay decisiones ni aprobaciones pendientes de acción inmediata! El flujo se encuentra optimizado.
            </div>
          ) : (
            <>
              {/* Unapproved workers approval */}
              {unapprovedWorkers.map(worker => (
                <div key={worker.id} className="bg-gray-950 p-4 rounded-xl border border-gray-850 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
                  <div className="flex items-center gap-3">
                    <div className="w-9 h-9 rounded-full bg-indigo-950/80 border border-indigo-900/40 flex items-center justify-center font-mono font-bold text-indigo-300 shrink-0">
                      {worker.name.charAt(0).toUpperCase()}
                    </div>
                    <div className="space-y-0.5">
                      <h4 className="text-xs font-bold text-white">{worker.name}</h4>
                      <p className="text-[10px] text-gray-550 font-mono">
                        Especialidad: {worker.specialty || "Desarrollador"} • {worker.provider === "gitlab" ? "GitLab" : "GitHub"}: @{worker.githubUsername || worker.gitlabUsername}
                      </p>
                    </div>
                  </div>
                  <button
                    onClick={() => handleApproveWorker(worker.id, true)}
                    className="bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-[10px] uppercase font-mono px-3 py-1.5 rounded-lg transition shrink-0 cursor-pointer shadow-sm shadow-emerald-950/35"
                  >
                    Autorizar Colaborador
                  </button>
                </div>
              ))}

              {/* Unassigned tasks assignment */}
              {unassignedTodoTasks.map(task => (
                <div key={task.id} className="bg-gray-950 p-4 rounded-xl border border-gray-850 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
                  <div className="flex items-center gap-3">
                    <div className="w-9 h-9 rounded-full bg-amber-950/30 border border-amber-900/35 flex items-center justify-center text-amber-400 shrink-0">
                      <CheckSquare className="w-4 h-4" />
                    </div>
                    <div className="space-y-0.5 min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        <span className="text-[9px] font-mono text-indigo-450">ID: {task.id.slice(-6).toUpperCase()}</span>
                        <h4 className="text-xs font-bold text-white truncate">{task.title}</h4>
                      </div>
                      <p className="text-[10px] text-gray-500 max-w-md line-clamp-1 font-sans">{task.description || "Sin descripción disponible."}</p>
                    </div>
                  </div>
                  <button
                    onClick={() => {
                      setSelectedTaskForAssign(task);
                      setAssigneeId(task.assigneeId || workers.filter(w => w.isApproved)[0]?.id || "");
                    }}
                    className="bg-indigo-650 hover:bg-indigo-600 text-white font-bold text-[10px] uppercase font-mono px-3 py-1.5 rounded-lg transition shrink-0 cursor-pointer shadow-sm"
                  >
                    Asignar Tarea
                  </button>
                </div>
              ))}

              {/* PR reviews */}
              {pendingPrTasks.map(task => (
                <div key={task.id} className="bg-gray-950 p-4 rounded-xl border border-gray-850 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
                  <div className="flex items-center gap-3">
                    <div className="w-9 h-9 rounded-full bg-indigo-950/80 border border-indigo-900/40 flex items-center justify-center text-indigo-300 shrink-0">
                      <GitPullRequest className="w-4 h-4 animate-pulse" />
                    </div>
                    <div className="space-y-0.5 min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        <span className="text-[9px] bg-indigo-950/80 text-indigo-300 px-1.5 py-0.5 rounded font-mono">PR #{task.githubPrNumber}</span>
                        <h4 className="text-xs font-bold text-white truncate">{task.title}</h4>
                      </div>
                      <p className="text-[10px] text-gray-500 font-sans">
                        Rama: <span className="font-mono text-indigo-400">{task.branchName}</span>
                      </p>
                    </div>
                  </div>
                  <a
                    href={isGitLab 
                      ? `https://gitlab.com/${gitOwner}/${gitRepo}/-/merge_requests/${task.githubPrNumber}`
                      : `https://github.com/${gitOwner}/${gitRepo}/pull/${task.githubPrNumber}`
                    }
                    target="_blank"
                    rel="noreferrer"
                    className="bg-gray-850 hover:bg-gray-800 text-white border border-gray-800 hover:border-gray-750 font-bold text-[10px] uppercase font-mono px-3 py-1.5 rounded-lg transition shrink-0 cursor-pointer flex items-center gap-1 shadow-sm"
                  >
                    Ver en {isGitLab ? "GitLab" : "GitHub"} <ExternalLink className="w-3 h-3" />
                  </a>
                </div>
              ))}
            </>
          )}
        </div>
      </div>

      {/* Explicitly Blocked Tasks List (Mejora 7) */}
      <div className="bg-gray-900 border border-gray-800 p-5 rounded-2xl space-y-4 shadow-xl">
        <div className="border-b border-gray-850 pb-3">
          <h3 className="text-sm font-semibold text-white flex items-center gap-2">
            <AlertCircle className="w-4 h-4 text-red-400" /> Tareas Bloqueadas / Impedimentos Activos
          </h3>
          <p className="text-[11px] text-gray-400">Control de impedimentos y bloqueo técnico.</p>
        </div>

        {explicitlyBlockedTasks.length === 0 ? (
          <div className="bg-gray-950/50 p-6 rounded-xl border border-gray-850 text-center text-xs text-gray-550 font-sans">
            🟢 No hay tareas con bloqueos de desarrollo detectados.
          </div>
        ) : (
          <div className="space-y-3">
            {explicitlyBlockedTasks.map(task => {
              const dev = workers.find(w => w.id === task.assigneeId);
              return (
                <div key={task.id} className="bg-gray-950 p-4 rounded-xl border border-red-900/30 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <span className="text-[9px] font-bold px-1.5 py-0.5 rounded bg-red-950 text-red-450 border border-red-900/40 font-mono">BLOQUEADO</span>
                      <h4 className="text-xs font-bold text-white">{task.title}</h4>
                    </div>
                    <p className="text-[10px] text-gray-400 font-sans leading-relaxed">
                      {task.description || "No se ha especificado el motivo del bloqueo."}
                    </p>
                  </div>
                  <div className="flex items-center gap-3 shrink-0">
                    <div className="text-right space-y-0.5">
                      <span className="text-[8.5px] text-gray-550 block font-bold uppercase tracking-wider font-mono">Asignado a:</span>
                      <span className="text-[11px] font-semibold text-indigo-300 font-sans">{dev ? dev.name : "Sin Asignar"}</span>
                    </div>
                    <button 
                      onClick={() => {
                        setSelectedTaskForAssign(task);
                        setAssigneeId(task.assigneeId || "");
                      }}
                      className="p-2 rounded-lg bg-gray-900 hover:bg-gray-850 border border-gray-850 hover:border-gray-800 text-gray-450 hover:text-white transition cursor-pointer"
                      title="Reasignar desarrollador"
                    >
                      <Users className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
