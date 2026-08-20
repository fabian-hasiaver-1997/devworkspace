import React from "react";
import { Loader2, Server, Database, ShieldCheck, AlertTriangle, RefreshCw, CheckCircle2 } from "lucide-react";
import { getApiBaseUrl } from "../lib/apiClient";

interface StartupScreenProps {
  status: "STARTING" | "CHECKING" | "ERROR" | "DEGRADED";
  diagnostics: {
    apiConnected: boolean;
    storageEngine: string;
    storageConnected: boolean;
    hasLeader: boolean;
    bootstrapCompleted: boolean;
    errorMessage?: string;
  };
  onRetry: () => void;
  onContinueAnyway?: () => void;
}

export const StartupScreen: React.FC<StartupScreenProps> = ({
  status,
  diagnostics,
  onRetry,
  onContinueAnyway,
}) => {
  const activeBaseUrl = getApiBaseUrl() || (typeof window !== "undefined" ? window.location.origin : "");

  return (
    <div className="min-h-screen bg-[#0d1117] text-white flex flex-col items-center justify-center p-4 selection:bg-emerald-500/30">
      {/* Background Subtle Glow */}
      <div className="absolute inset-0 overflow-hidden pointer-events-none">
        <div className="absolute -top-40 -left-40 w-96 h-96 bg-emerald-500/10 rounded-full blur-3xl"></div>
        <div className="absolute -bottom-40 -right-40 w-96 h-96 bg-blue-500/10 rounded-full blur-3xl"></div>
      </div>

      <div className="w-full max-w-md bg-[#161b22] border border-gray-800/80 rounded-2xl p-6 shadow-2xl relative z-10">
        {/* Header */}
        <div className="flex items-center space-x-3 mb-6 pb-4 border-b border-gray-800">
          <div className="w-10 h-10 rounded-xl bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-center text-emerald-400 font-bold">
            DW
          </div>
          <div>
            <h1 className="text-base font-semibold text-gray-100">
              DevWorkspace Automator
            </h1>
            <p className="text-xs text-gray-400 font-mono">
              Iniciando motor de ejecución & almacenamiento...
            </p>
          </div>
        </div>

        {/* Diagnostics Checklist */}
        <div className="space-y-3 mb-6">
          {/* Diagnostic 1: API & Server */}
          <div className="flex items-center justify-between p-3 rounded-xl bg-[#0d1117]/60 border border-gray-800/50">
            <div className="flex items-center space-x-3">
              <Server className="w-4 h-4 text-gray-400" />
              <div>
                <p className="text-xs font-medium text-gray-200">Servidor API & Backend</p>
                <p className="text-[11px] text-gray-400 font-mono truncate max-w-[220px]">
                  {activeBaseUrl || "Origen local/web"}
                </p>
              </div>
            </div>
            {diagnostics.apiConnected ? (
              <span className="flex items-center text-xs text-emerald-400 font-medium gap-1">
                <CheckCircle2 className="w-3.5 h-3.5" /> En línea
              </span>
            ) : status === "ERROR" ? (
              <span className="flex items-center text-xs text-rose-400 font-medium gap-1">
                <AlertTriangle className="w-3.5 h-3.5" /> Inaccesible
              </span>
            ) : (
              <Loader2 className="w-4 h-4 text-gray-400 animate-spin" />
            )}
          </div>

          {/* Diagnostic 2: Storage Engine */}
          <div className="flex items-center justify-between p-3 rounded-xl bg-[#0d1117]/60 border border-gray-800/50">
            <div className="flex items-center space-x-3">
              <Database className="w-4 h-4 text-gray-400" />
              <div>
                <p className="text-xs font-medium text-gray-200">Motor de Almacenamiento</p>
                <p className="text-[11px] text-gray-400 font-mono">
                  {diagnostics.storageEngine ? diagnostics.storageEngine.toUpperCase() : "SQLITE / LOCAL"}
                </p>
              </div>
            </div>
            {diagnostics.storageConnected ? (
              <span className="flex items-center text-xs text-emerald-400 font-medium gap-1">
                <CheckCircle2 className="w-3.5 h-3.5" /> Listo
              </span>
            ) : (
              <span className="flex items-center text-xs text-amber-400 font-medium gap-1">
                <ShieldCheck className="w-3.5 h-3.5" /> Fallback local
              </span>
            )}
          </div>

          {/* Diagnostic 3: Project Leader / Bootstrap */}
          <div className="flex items-center justify-between p-3 rounded-xl bg-[#0d1117]/60 border border-gray-800/50">
            <div className="flex items-center space-x-3">
              <ShieldCheck className="w-4 h-4 text-gray-400" />
              <div>
                <p className="text-xs font-medium text-gray-200">Estado de Bootstrap</p>
                <p className="text-[11px] text-gray-400 font-mono">
                  {diagnostics.hasLeader ? "Project Leader configurado" : "Primer inicio detectado"}
                </p>
              </div>
            </div>
            {diagnostics.hasLeader ? (
              <span className="text-xs text-emerald-400 font-medium">Inicializado</span>
            ) : (
              <span className="text-xs text-blue-400 font-medium">Asistente listo</span>
            )}
          </div>
        </div>

        {/* Error / Degraded Notices */}
        {diagnostics.errorMessage && (
          <div className="p-3 mb-5 rounded-xl bg-rose-500/10 border border-rose-500/20 text-rose-300 text-xs">
            <p className="font-semibold mb-1 flex items-center gap-1.5">
              <AlertTriangle className="w-3.5 h-3.5 text-rose-400" />
              Aviso de conexión
            </p>
            <p className="font-mono text-[11px] opacity-90">{diagnostics.errorMessage}</p>
          </div>
        )}

        {/* Actions */}
        <div className="flex flex-col sm:flex-row gap-2 pt-2">
          {status === "ERROR" ? (
            <button
              onClick={onRetry}
              className="w-full flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-medium transition duration-150 shadow-lg shadow-emerald-900/30 cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              Reintentar Conexión
            </button>
          ) : (
            <div className="w-full flex items-center justify-center py-2 text-xs text-gray-400 font-mono gap-2">
              <Loader2 className="w-3.5 h-3.5 text-emerald-400 animate-spin" />
              Cargando interfaz...
            </div>
          )}

          {onContinueAnyway && status === "ERROR" && (
            <button
              onClick={onContinueAnyway}
              className="w-full py-2.5 px-4 rounded-xl bg-gray-800 hover:bg-gray-700 text-gray-300 text-xs font-medium transition cursor-pointer"
            >
              Continuar en modo offline
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
