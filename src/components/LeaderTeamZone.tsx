import React from "react";
import { 
  Users, 
  TrendingUp, 
  PlayCircle, 
  UserPlus, 
  Send, 
  RefreshCw 
} from "lucide-react";
import { Task, WorkerProfile, AppConfig } from "../types";

interface LeaderTeamZoneProps {
  tasks: Task[];
  workers: WorkerProfile[];
  config: AppConfig;
  workloadData: any[];
  handleApproveWorker: (workerId: string, approve: boolean) => void;
  inviteName: string;
  setInviteName: (v: string) => void;
  inviteGithubUsername: string;
  setInviteGithubUsername: (v: string) => void;
  inviteEmail: string;
  setInviteEmail: (v: string) => void;
  inviting: boolean;
  handleInviteSubmit: (e: React.FormEvent) => void;
}

export default function LeaderTeamZone({
  tasks,
  workers,
  config,
  workloadData,
  handleApproveWorker,
  inviteName,
  setInviteName,
  inviteGithubUsername,
  setInviteGithubUsername,
  inviteEmail,
  setInviteEmail,
  inviting,
  handleInviteSubmit
}: LeaderTeamZoneProps) {
  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Team State & Workload (Mejora 4 & 5) */}
        <div className="lg:col-span-7 bg-gray-900 border border-gray-800 p-5 rounded-2xl space-y-4 shadow-xl">
          <div className="border-b border-gray-850 pb-3">
            <h3 className="text-sm font-semibold text-white flex items-center gap-2">
              <Users className="w-4 h-4 text-emerald-450" /> Rendimiento y Estado del Equipo
            </h3>
            <p className="text-[11px] text-gray-400">Monitorea la carga, especialidades y entornos activos de tus desarrolladores autorizados.</p>
          </div>

          <div className="space-y-3.5">
            {workers.filter(w => w.isApproved).length === 0 ? (
              <p className="text-xs text-gray-550 italic text-center py-6">No hay colaboradores autorizados. Usa la sección inferior para invitarlos.</p>
            ) : (
              workers.filter(w => w.isApproved).map(worker => {
                const activeDevTask = tasks.find(t => t.assigneeId === worker.id && t.listId === config.trelloInProgressListId);
                const isWorkloaded = tasks.filter(t => t.assigneeId === worker.id && t.listId === config.trelloInProgressListId).length >= 2;
                return (
                  <div key={worker.id} className="bg-gray-950 p-4 rounded-xl border border-gray-850 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
                    <div className="flex items-center gap-3">
                      <div className="relative shrink-0">
                        <div className="w-10 h-10 rounded-full bg-gray-900 border border-gray-850 flex items-center justify-center font-mono font-bold text-indigo-450">
                          {worker.name.charAt(0).toUpperCase()}
                        </div>
                        <span className="absolute bottom-0.5 right-0.5 w-2.5 h-2.5 rounded-full bg-emerald-500 border border-gray-950"></span>
                      </div>
                      <div className="space-y-0.5">
                        <h4 className="text-xs font-bold text-white">{worker.name}</h4>
                        <p className="text-[10px] text-gray-550 font-mono">Especialidad: <span className="text-gray-350">{worker.specialty || "Desarrollador"}</span></p>
                        {activeDevTask ? (
                          <p className="text-[10.5px] text-indigo-300 font-sans flex items-center gap-1.5 mt-0.5">
                            <PlayCircle className="w-3.5 h-3.5 text-indigo-400 shrink-0" /> Desarrollando: <strong className="font-medium line-clamp-1">{activeDevTask.title}</strong>
                          </p>
                        ) : (
                          <p className="text-[10px] text-gray-500 font-sans italic mt-0.5">Disponible para asignación de tareas</p>
                        )}
                      </div>
                    </div>
                    <div className="flex items-center gap-4">
                      <div className="text-right space-y-0.5">
                        <span className="text-[8.5px] text-gray-500 block uppercase font-bold tracking-wider font-mono">Carga Trabajo</span>
                        <span className={`text-[9.5px] font-bold px-2 py-0.5 rounded font-mono border ${
                          isWorkloaded 
                            ? "bg-amber-950/60 border-amber-900/40 text-amber-400" 
                            : "bg-emerald-950/40 border-emerald-900/30 text-emerald-450"
                        }`}>
                          {isWorkloaded ? "ALTA CARGA" : "SALUDABLE"}
                        </span>
                      </div>
                      <button
                        onClick={() => handleApproveWorker(worker.id, false)}
                        className="text-[9px] text-gray-600 hover:text-red-400 font-mono uppercase font-semibold cursor-pointer"
                        title="Revocar acceso de desarrollador"
                      >
                        Revocar
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>

        {/* Workload Distribution Bars (Mejora 5) */}
        <div className="lg:col-span-5 bg-gray-900 border border-gray-800 p-5 rounded-2xl space-y-4 shadow-xl flex flex-col justify-between">
          <div className="space-y-0.5 border-b border-gray-850 pb-3">
            <h3 className="text-sm font-semibold text-white flex items-center gap-2">
              <TrendingUp className="w-4 h-4 text-emerald-450" /> Distribución y Balance de Carga
            </h3>
            <p className="text-[11px] text-gray-400">Balance comparativo de tareas por colaborador en tiempo real.</p>
          </div>

          <div className="space-y-4.5 my-3 flex-1 flex flex-col justify-center">
            {workloadData.length === 0 ? (
              <p className="text-xs text-gray-500 text-center font-sans">No hay colaboradores activos para graficar.</p>
            ) : (
              workloadData.map(data => {
                const total = data.total || 1;
                const todoP = Math.round((data.todo / total) * 100);
                const inP = Math.round((data.inProgress / total) * 100);
                const doneP = Math.round((data.done / total) * 100);
                return (
                  <div key={data.worker.id} className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold text-white">{data.worker.name}</span>
                      <span className="text-[10px] text-gray-500 font-mono">
                        Total: <strong className="text-indigo-400 font-bold">{data.total}</strong> tareas ({data.inProgress} progreso)
                      </span>
                    </div>
                    {/* Comparative CSS Bar */}
                    <div className="w-full bg-gray-950 rounded-full h-3 overflow-hidden flex border border-gray-850">
                      {data.todo > 0 && (
                        <div 
                          className="bg-indigo-650 h-full transition-all" 
                          style={{ width: `${todoP}%` }} 
                          title={`Por Hacer: ${data.todo} tareas`}
                        ></div>
                      )}
                      {data.inProgress > 0 && (
                        <div 
                          className="bg-amber-500 h-full transition-all" 
                          style={{ width: `${inP}%` }} 
                          title={`En Progreso: ${data.inProgress} tareas`}
                        ></div>
                      )}
                      {data.done > 0 && (
                        <div 
                          className="bg-emerald-500 h-full transition-all" 
                          style={{ width: `${doneP}%` }} 
                          title={`Terminadas: ${data.done} tareas`}
                        ></div>
                      )}
                    </div>
                    <div className="flex gap-2.5 text-[9px] text-gray-500 font-mono">
                      <span className="flex items-center gap-1"><span className="w-1.5 h-1.5 bg-indigo-600 rounded"></span> Por Hacer ({data.todo})</span>
                      <span className="flex items-center gap-1"><span className="w-1.5 h-1.5 bg-amber-500 rounded"></span> Progreso ({data.inProgress})</span>
                      <span className="flex items-center gap-1"><span className="w-1.5 h-1.5 bg-emerald-500 rounded"></span> Hecho ({data.done})</span>
                    </div>
                  </div>
                );
              })
            )}
          </div>

          {/* Velocity stats */}
          <div className="bg-gray-950/60 p-3 rounded-xl border border-gray-850 space-y-1 text-center font-mono text-[10px]">
            <span className="text-gray-500 block uppercase tracking-wide font-bold">Métrica de Velocidad del Sprint (Velocity)</span>
            <span className="text-xs font-semibold text-white">Promedio: <strong className="text-emerald-400 font-bold font-mono">1.4 tareas/día</strong> por desarrollador</span>
          </div>
        </div>
      </div>

      {/* Invite section form (preserving existing) */}
      <div className="bg-gray-900 border border-gray-800 rounded-2xl p-6">
        <div className="pb-3 border-b border-gray-850 mb-4">
          <h3 className="text-sm font-semibold text-white flex items-center gap-2">
            <UserPlus className="w-4 h-4 text-indigo-400" /> Registrar e Invitar Nuevo Colaborador al Repositorio
          </h3>
          <p className="text-[11px] text-gray-400">Agrega nuevos desarrolladores para darles acceso a las tareas y configurar sus entornos favoritos.</p>
        </div>
        <form onSubmit={handleInviteSubmit} className="grid grid-cols-1 md:grid-cols-4 gap-4 items-end">
          <div className="space-y-1">
            <label className="block text-[10px] font-bold text-gray-400 uppercase tracking-wider font-mono">Nombre Completo</label>
            <input
              type="text"
              required
              placeholder="Ej. Juan Pérez"
              value={inviteName}
              onChange={(e) => setInviteName(e.target.value)}
              className="w-full bg-gray-950 border border-gray-800 focus:border-indigo-500 rounded-lg p-2.5 text-xs text-white placeholder-gray-650 focus:outline-none font-sans"
            />
          </div>
          <div className="space-y-1">
            <label className="block text-[10px] font-bold text-gray-400 uppercase tracking-wider font-mono">Usuario GitHub/GitLab</label>
            <input
              type="text"
              required
              placeholder="ej-username"
              value={inviteGithubUsername}
              onChange={(e) => setInviteGithubUsername(e.target.value)}
              className="w-full bg-gray-950 border border-gray-800 focus:border-indigo-500 rounded-lg p-2.5 text-xs text-white placeholder-gray-650 focus:outline-none font-mono"
            />
          </div>
          <div className="space-y-1">
            <label className="block text-[10px] font-bold text-gray-400 uppercase tracking-wider font-mono">Correo Electrónico</label>
            <input
              type="email"
              placeholder="juan@ejemplo.com"
              value={inviteEmail}
              onChange={(e) => setInviteEmail(e.target.value)}
              className="w-full bg-gray-950 border border-gray-800 focus:border-indigo-500 rounded-lg p-2.5 text-xs text-white placeholder-gray-650 focus:outline-none font-sans"
            />
          </div>
          <button
            type="submit"
            disabled={inviting || !inviteGithubUsername || !inviteName}
            className="bg-emerald-600 hover:bg-emerald-500 disabled:bg-gray-850 disabled:text-gray-500 text-white text-xs font-semibold py-2.5 px-4 rounded-xl transition duration-150 flex items-center justify-center gap-2 cursor-pointer shadow-md"
          >
            {inviting ? <RefreshCw className="w-4 h-4 animate-spin" /> : <><Send className="w-3.5 h-3.5" /> Enviar Invitación</>}
          </button>
        </form>
      </div>
    </div>
  );
}
