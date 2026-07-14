import React from "react";
import { 
  Activity, 
  GitBranch, 
  Slack, 
  Search 
} from "lucide-react";

interface LeaderActivityZoneProps {
  logs: any[];
  messages: any[];
  logSearchQuery: string;
  setLogSearchQuery: (v: string) => void;
}

export default function LeaderActivityZone({
  logs,
  messages,
  logSearchQuery,
  setLogSearchQuery
}: LeaderActivityZoneProps) {
  // Sort and unify logs and messages
  const sortedUnifiedActivity = [
    ...logs.map(l => ({ ...l, type: "git", time: new Date(l.createdAt || Date.now()) })),
    ...messages.map(m => ({ ...m, type: "slack", time: new Date(m.timestamp || Date.now()) }))
  ]
    .sort((a, b) => b.time.getTime() - a.time.getTime())
    .slice(0, 15);

  const filteredLogs = logs.filter(log => {
    if (!logSearchQuery.trim()) return true;
    const q = logSearchQuery.toLowerCase();
    return (
      log.createdByName.toLowerCase().includes(q) ||
      log.taskTitle.toLowerCase().includes(q) ||
      log.branchName.toLowerCase().includes(q) ||
      log.status.toLowerCase().includes(q)
    );
  });

  return (
    <div className="space-y-6">
      {/* Unified Real-time Activity Feed (Mejora 3) */}
      <div className="bg-gray-900 border border-gray-800 p-5 rounded-2xl space-y-4 shadow-xl">
        <div className="border-b border-gray-850 pb-3">
          <h3 className="text-sm font-semibold text-white flex items-center gap-2">
            <Activity className="w-4 h-4 text-blue-400" /> Línea de Tiempo de Actividad Unificada
          </h3>
          <p className="text-[11px] text-gray-400">Cronograma unificado de creación de ramas en Git, sincronizaciones e interacciones en canales de Slack.</p>
        </div>

        <div className="space-y-4 max-h-[340px] overflow-y-auto pr-1">
          {sortedUnifiedActivity.length === 0 ? (
            <p className="text-xs text-gray-500 text-center py-6 italic font-sans">No hay eventos registrados recientemente.</p>
          ) : (
            sortedUnifiedActivity.map((event, idx) => {
              const isGit = event.type === "git";
              return (
                <div key={idx} className="flex gap-3 text-xs">
                  <div className="flex flex-col items-center shrink-0">
                    <div className={`w-7 h-7 rounded-full flex items-center justify-center ${
                      isGit ? "bg-indigo-950 text-indigo-450 border border-indigo-900/50" : "bg-emerald-950 text-emerald-450 border border-emerald-900/40"
                    }`}>
                      {isGit ? <GitBranch className="w-3.5 h-3.5" /> : <Slack className="w-3.5 h-3.5" />}
                    </div>
                    {idx < sortedUnifiedActivity.length - 1 && <div className="w-0.5 h-full bg-gray-850 my-1 min-h-[16px]"></div>}
                  </div>
                  <div className="space-y-1 pb-3 flex-1">
                    <div className="flex items-center justify-between text-[10.5px]">
                      <span className="font-bold text-white">{isGit ? event.createdByName : (event as any).senderName}</span>
                      <span className="text-[9.5px] text-gray-550 font-mono">
                        {event.time.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
                      </span>
                    </div>
                    <p className="text-gray-400 font-sans leading-relaxed text-[11px]">
                      {isGit ? (
                        <>
                          Creado rama <span className="font-mono text-indigo-300">{(event as any).branchName}</span> para la tarea <strong className="text-gray-200">{(event as any).taskTitle}</strong> con estado <span className="text-emerald-400 font-medium font-mono">{(event as any).status}</span>.
                        </>
                      ) : (
                        <>
                          Enviado a <span className="font-mono text-emerald-350">{(event as any).channel}</span>: <span className="italic text-gray-350">"{(event as any).text}"</span>
                        </>
                      )}
                    </p>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>

      {/* Developer Log Tracking Section (preserving original) */}
      <div className="bg-gray-900 border border-gray-800 rounded-2xl p-6 shadow-xl">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-4 pb-2 border-b border-gray-850/50">
          <h3 className="text-sm font-semibold text-white flex items-center gap-2">
            <GitBranch className="w-4 h-4 text-emerald-400" /> Historial de Ramas de Trabajo Automatizadas ({filteredLogs.length})
          </h3>
          
          <div className="relative w-full sm:w-60">
            <Search className="absolute left-2.5 top-2 w-3.5 h-3.5 text-gray-500" />
            <input
              type="text"
              placeholder="Filtrar por dev, tarea, rama..."
              value={logSearchQuery}
              onChange={(e) => setLogSearchQuery(e.target.value)}
              className="w-full bg-gray-950 border border-gray-850 focus:border-emerald-500 text-[11px] text-white placeholder-gray-650 rounded-lg pl-8 pr-7 py-1.5 focus:outline-none font-sans"
            />
          </div>
        </div>

        <div className="overflow-x-auto rounded-xl border border-gray-850">
          <table className="w-full text-xs text-left text-gray-400 font-sans">
            <thead className="bg-gray-950 text-gray-400 text-[10px] font-bold uppercase tracking-wider font-mono">
              <tr>
                <th className="p-3">Desarrollador</th>
                <th className="p-3">Tarea en Trello</th>
                <th className="p-3">Rama en Git</th>
                <th className="p-3 text-center">Estado</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-850">
              {filteredLogs.length === 0 ? (
                <tr>
                  <td colSpan={4} className="p-6 text-center text-gray-550 italic bg-gray-900/40">
                    No se encontraron registros de ramas automatizadas.
                  </td>
                </tr>
              ) : (
                filteredLogs.map((log) => (
                  <tr key={log.id} className="hover:bg-gray-950/30 transition">
                    <td className="p-3 font-semibold text-white">{log.createdByName}</td>
                    <td className="p-3 font-medium text-gray-300">{log.taskTitle}</td>
                    <td className="p-3 font-mono text-indigo-400 max-w-[200px] break-words">{log.branchName}</td>
                    <td className="p-3 text-center">
                      <span className={`px-2 py-0.5 rounded border text-[10px] font-mono ${
                        log.status === "workspace_created"
                          ? "bg-purple-950/60 text-purple-400 border-purple-900/50" 
                          : log.status === "pr_created"
                          ? "bg-blue-950/60 text-blue-400 border-blue-900/50"
                          : "bg-emerald-950/60 text-emerald-450 border-emerald-900/30"
                      }`}>
                        {log.status === "merged" ? "FUSIONADO" : log.status === "pr_created" ? "PR ABIERTO" : "RAMA LISTA"}
                      </span>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
