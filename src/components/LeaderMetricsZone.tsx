import React from "react";
import { 
  TrendingUp, 
  Layers, 
  Calendar, 
  ShieldCheck, 
  RefreshCw 
} from "lucide-react";

interface LeaderMetricsZoneProps {
  progressPercent: number;
  totalTasksCount: number;
  doneTasksCount: number;
  todoTasksCount: number;
  inProgressTasksCount: number;
  domainCoverage: any[];
  milestones: any[];
  loadingAiReport: boolean;
  aiReport: string | null;
  fetchLeaderAiAssist: () => void;
}

export default function LeaderMetricsZone({
  progressPercent,
  totalTasksCount,
  doneTasksCount,
  todoTasksCount,
  inProgressTasksCount,
  domainCoverage,
  milestones,
  loadingAiReport,
  aiReport,
  fetchLeaderAiAssist
}: LeaderMetricsZoneProps) {
  return (
    <div className="space-y-6 font-sans">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Sprint Status & Burndown (Mejora 6) */}
        <div className="lg:col-span-4 bg-gray-900 border border-gray-800 p-5 rounded-2xl space-y-4 shadow-xl flex flex-col justify-between">
          <div className="space-y-1 border-b border-gray-850 pb-3">
            <span className="text-[9.5px] font-bold text-pink-400 uppercase tracking-wider font-mono">Burndown de Sprint</span>
            <h3 className="text-sm font-semibold text-white">Avance de Sprint Q3</h3>
          </div>

          <div className="py-4 text-center space-y-2 flex-1 flex flex-col justify-center">
            <div className="inline-flex items-center justify-center relative">
              {/* Circular gauge styling */}
              <div className="w-24 h-24 rounded-full border-[6px] border-gray-950 flex flex-col items-center justify-center relative">
                <span className="text-xl font-extrabold text-white font-mono">{progressPercent}%</span>
                <span className="text-[8px] text-gray-500 uppercase font-mono font-bold">Completado</span>
                <div className="absolute inset-0 rounded-full border-[6px] border-pink-500/80 border-t-transparent border-l-transparent animate-pulse"></div>
              </div>
            </div>
            <p className="text-[11px] text-gray-400 leading-relaxed max-w-xs mx-auto">
              Se han completado <strong className="text-pink-300 font-bold font-mono">{doneTasksCount}</strong> de <strong className="text-white font-bold font-mono">{totalTasksCount}</strong> historias de usuario planificadas.
            </p>
          </div>

          <div className="grid grid-cols-2 gap-2 bg-gray-950/60 p-2.5 rounded-xl border border-gray-850 font-mono text-[9px] text-center">
            <div className="space-y-0.5">
              <span className="text-gray-550 block font-bold uppercase">Pendientes</span>
              <span className="text-xs font-bold text-indigo-400">{todoTasksCount + inProgressTasksCount} historias</span>
            </div>
            <div className="space-y-0.5 border-l border-gray-850">
              <span className="text-gray-550 block font-bold uppercase">Velocidad</span>
              <span className="text-xs font-bold text-emerald-400">9.8 pts/sprint</span>
            </div>
          </div>
        </div>

        {/* Project Coverage Map (Mejora 13) */}
        <div className="lg:col-span-8 bg-gray-900 border border-gray-800 p-5 rounded-2xl space-y-4 shadow-xl">
          <div className="border-b border-gray-850 pb-3">
            <h3 className="text-sm font-semibold text-white flex items-center gap-2">
              <Layers className="w-4 h-4 text-pink-400" /> Mapa de Cobertura de Dominios
            </h3>
            <p className="text-[11px] text-gray-400">Desglose de tareas clasificadas semánticamente para asegurar cobertura de dominios técnicos.</p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {domainCoverage.map((dom, idx) => (
              <div key={idx} className="bg-gray-950/50 p-3.5 rounded-xl border border-gray-850/85 space-y-2">
                <div className="flex items-center justify-between text-xs font-semibold">
                  <span className="text-white">{dom.label}</span>
                  <span className="text-[10px] text-pink-450 font-mono">{dom.progress}%</span>
                </div>
                <div className="w-full bg-gray-905 rounded-full h-1.5 overflow-hidden">
                  <div 
                    className="bg-pink-550 h-full rounded-full transition-all" 
                    style={{ width: `${dom.progress}%` }}
                  ></div>
                </div>
                <div className="flex items-center justify-between text-[10px] text-gray-500 font-mono">
                  <span>Total: {dom.total} tareas</span>
                  <span>Sincronizadas: {dom.done} hechas</span>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Project Calendar (Mejora 11) */}
        <div className="lg:col-span-5 bg-gray-900 border border-gray-800 p-5 rounded-2xl space-y-4 shadow-xl">
          <div className="border-b border-gray-850 pb-3">
            <h3 className="text-sm font-semibold text-white flex items-center gap-2">
              <Calendar className="w-4 h-4 text-pink-450" /> Calendario de Entregas e Hitos
            </h3>
            <p className="text-[11px] text-gray-400">Hitos clave del roadmap del sprint de automatización.</p>
          </div>

          <div className="space-y-3">
            {milestones.map((ms, idx) => (
              <div key={idx} className="bg-gray-950/60 p-3 rounded-xl border border-gray-850 flex items-start gap-3">
                <div className="p-2 bg-pink-950/30 text-pink-400 rounded-lg shrink-0 text-center font-mono">
                  <span className="text-[9px] font-bold block uppercase">Hito</span>
                  <span className="text-[11px] font-extrabold">{idx + 1}</span>
                </div>
                <div className="space-y-0.5 flex-1 min-w-0">
                  <div className="flex items-center justify-between">
                    <h4 className="text-xs font-bold text-white truncate">{ms.title}</h4>
                    <span className="text-[9.5px] font-mono text-pink-400 font-bold shrink-0">{ms.date}</span>
                  </div>
                  <p className="text-[10px] text-gray-400 leading-snug font-sans">{ms.desc}</p>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* AI Coach Assistant (Mejora 12) */}
        <div className="lg:col-span-7 bg-gray-900 border border-gray-800 p-5 rounded-2xl space-y-4 shadow-xl flex flex-col justify-between">
          <div className="flex items-center justify-between border-b border-gray-850 pb-3">
            <div className="space-y-0.5">
              <h3 className="text-sm font-semibold text-white flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-pink-450 animate-pulse" /> Asistente Ágil de IA (Agile Coach Report)
              </h3>
              <p className="text-[11px] text-gray-400">Informe estratégico y recomendaciones ejecutivas generadas por Gemini.</p>
            </div>
            <button
              onClick={fetchLeaderAiAssist}
              disabled={loadingAiReport}
              className="bg-indigo-600 hover:bg-indigo-500 disabled:bg-gray-800 text-white font-mono text-[9px] uppercase font-bold px-2.5 py-1.5 rounded-lg border border-indigo-500 transition cursor-pointer flex items-center gap-1 shrink-0 shadow-md shadow-indigo-950/40"
            >
              <RefreshCw className={`w-3 h-3 ${loadingAiReport ? "animate-spin" : ""}`} />
              Actualizar
            </button>
          </div>

          <div className="bg-gray-950 p-4 rounded-xl border border-gray-850 h-[220px] overflow-y-auto font-sans text-xs text-gray-300 space-y-3 leading-relaxed">
            {loadingAiReport ? (
              <div className="flex flex-col items-center justify-center h-full space-y-3">
                <RefreshCw className="w-8 h-8 text-pink-500 animate-spin" />
                <p className="text-xs text-gray-500 font-mono animate-pulse">Analizando tableros, código e interacciones en tiempo real con Gemini...</p>
              </div>
            ) : aiReport ? (
              <div className="space-y-3">
                {aiReport.split("\n\n").map((para, pIdx) => {
                  if (para.startsWith("###")) {
                    return <h4 key={pIdx} className="text-xs font-bold text-white border-b border-gray-850/60 pb-1 mt-3">{para.replace("###", "").trim()}</h4>;
                  } else if (para.startsWith("####")) {
                    return <h5 key={pIdx} className="text-[11px] font-bold text-indigo-400 mt-2">{para.replace("####", "").trim()}</h5>;
                  } else if (para.startsWith("-") || para.startsWith("*")) {
                    return (
                      <ul key={pIdx} className="list-disc pl-4 space-y-1 text-gray-300 font-sans">
                        {para.split("\n").map((li, lIdx) => (
                          <li key={lIdx}>{li.replace(/^[\s-*]+/, "").replace(/\*\*(.*?)\*\*/g, "$1")}</li>
                        ))}
                      </ul>
                    );
                  }
                  return <p key={pIdx} className="font-sans text-gray-350">{para.replace(/\*\*(.*?)\*\*/g, "$1")}</p>;
                })}
              </div>
            ) : (
              <p className="text-gray-500 italic text-center py-8 font-sans">No se ha podido cargar el reporte de asistencia ágil de IA.</p>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
