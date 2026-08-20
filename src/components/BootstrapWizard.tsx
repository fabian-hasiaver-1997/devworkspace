import React, { useState } from "react";
import { motion, AnimatePresence } from "motion/react";
import { 
  ShieldCheck, 
  Database, 
  User, 
  Key, 
  Mail, 
  CheckCircle2, 
  AlertCircle, 
  Loader2, 
  ArrowRight, 
  Server, 
  Check, 
  HardDrive,
  Sparkles,
  Lock
} from "lucide-react";
import { apiFetch } from "../lib/apiClient";

interface BootstrapWizardProps {
  onBootstrapComplete: (token: string, leaderEmail: string) => void;
}

export const BootstrapWizard: React.FC<BootstrapWizardProps> = ({ onBootstrapComplete }) => {
  const [step, setStep] = useState<1 | 2 | 3>(1);
  
  // Step 1: Leader Form
  const [leaderForm, setLeaderForm] = useState({
    fullName: "",
    email: "",
    password: "",
    confirmPassword: ""
  });
  const [leaderToken, setLeaderToken] = useState<string | null>(null);

  // Step 2: Storage Form
  const [storageProvider, setStorageProvider] = useState<"local" | "sqlite" | "mysql" | "mariadb" | "postgres">("local");
  const [storageForm, setStorageForm] = useState({
    host: "localhost",
    port: "3306",
    user: "root",
    password: "",
    database: "devworkspace",
    filePath: "./data/devworkspace.sqlite"
  });

  // UI States
  const [loading, setLoading] = useState(false);
  const [testSuccess, setTestSuccess] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  // Handle Leader Creation
  const handleCreateLeader = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccess(null);

    if (leaderForm.password !== leaderForm.confirmPassword) {
      setError("Las contraseñas no coinciden.");
      return;
    }

    setLoading(true);
    try {
      const response = await apiFetch("/api/bootstrap/create-leader", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(leaderForm)
      });
      const data = await response.json();

      if (response.ok && data.success) {
        setLeaderToken(data.token);
        // Save token in sessionStorage
        if (data.token) {
          sessionStorage.setItem("autoflow_token", data.token);
          sessionStorage.setItem("autoflow_session", JSON.stringify({
            role: "leader",
            email: leaderForm.email
          }));
        }
        setSuccess("¡Project Leader creado con éxito! Ahora configura el sistema de almacenamiento.");
        setTimeout(() => {
          setSuccess(null);
          setStep(2);
        }, 1200);
      } else {
        setError(data.error || "No se pudo crear el Project Leader.");
      }
    } catch (err: any) {
      setError("Error de comunicación con el servidor: " + err.message);
    } finally {
      setLoading(false);
    }
  };

  // Handle Storage Connection Test
  const handleTestConnection = async () => {
    setError(null);
    setTestSuccess(null);
    setLoading(true);

    try {
      const response = await apiFetch("/api/database/test", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Authorization": `Bearer ${leaderToken || sessionStorage.getItem("autoflow_token") || ""}`
        },
        body: JSON.stringify({
          provider: storageProvider,
          ...storageForm
        })
      });
      const data = await response.json();

      if (data.success) {
        setTestSuccess(data.message || "✓ Conexión exitosa con la base de datos.");
      } else {
        setError(data.message || "No se pudo conectar con el servidor de base de datos.");
      }
    } catch (err: any) {
      setError("Error al realizar la prueba de conexión: " + err.message);
    } finally {
      setLoading(false);
    }
  };

  // Handle Storage Configuration Finalization
  const handleInitializeStorage = async () => {
    setError(null);
    setSuccess(null);
    setLoading(true);

    try {
      const response = await apiFetch("/api/bootstrap/configure-storage", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Authorization": `Bearer ${leaderToken || sessionStorage.getItem("autoflow_token") || ""}`
        },
        body: JSON.stringify({
          provider: storageProvider,
          ...storageForm
        })
      });
      const data = await response.json();

      if (response.ok && data.success) {
        setSuccess("¡DevWorkspace inicializado con éxito!");
        setStep(3);
        setTimeout(() => {
          if (leaderToken) {
            onBootstrapComplete(leaderToken, leaderForm.email);
          } else {
            window.location.reload();
          }
        }, 1500);
      } else {
        setError(data.error || "Error al inicializar el almacenamiento.");
      }
    } catch (err: any) {
      setError("Error de comunicación durante la inicialización: " + err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#0d1117] flex items-center justify-center p-4 sm:p-6 lg:p-8 font-sans">
      <div className="absolute inset-0 overflow-hidden pointer-events-none opacity-20">
        <div className="absolute top-1/4 left-1/3 w-96 h-96 bg-indigo-600/30 rounded-full blur-3xl animate-pulse"></div>
        <div className="absolute bottom-1/4 right-1/3 w-96 h-96 bg-emerald-600/20 rounded-full blur-3xl animate-pulse delay-700"></div>
      </div>

      <motion.div 
        initial={{ opacity: 0, scale: 0.96 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={{ duration: 0.4 }}
        className="w-full max-w-2xl bg-gray-900 border border-gray-800 rounded-3xl p-6 sm:p-10 shadow-2xl relative z-10 text-white"
      >
        {/* Welcome Banner */}
        <div className="text-center space-y-2 mb-8">
          <div className="inline-flex items-center gap-2 px-3.5 py-1 bg-indigo-950/60 border border-indigo-800/50 rounded-full text-indigo-400 text-xs font-mono font-semibold tracking-wider uppercase">
            <Sparkles className="w-3.5 h-3.5" /> Configuración Inicial • DevWorkspace
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight">Bienvenido a DevWorkspace</h1>
          <p className="text-xs sm:text-sm text-gray-400 max-w-md mx-auto">
            Esta es la primera ejecución de la aplicación. Para comenzar, crea el Project Leader inicial.
          </p>
        </div>

        {/* Progress Stepper */}
        <div className="flex items-center justify-between max-w-md mx-auto mb-8 px-4">
          <div className={`flex items-center gap-2 ${step >= 1 ? "text-indigo-400 font-bold" : "text-gray-600"}`}>
            <div className={`w-7 h-7 rounded-full flex items-center justify-center text-xs font-mono ${step >= 1 ? "bg-indigo-600 text-white" : "bg-gray-800 text-gray-500"}`}>1</div>
            <span className="text-xs hidden sm:inline">Project Leader</span>
          </div>
          <div className={`flex-1 h-0.5 mx-3 ${step >= 2 ? "bg-indigo-600" : "bg-gray-800"}`}></div>
          <div className={`flex items-center gap-2 ${step >= 2 ? "text-indigo-400 font-bold" : "text-gray-600"}`}>
            <div className={`w-7 h-7 rounded-full flex items-center justify-center text-xs font-mono ${step >= 2 ? "bg-indigo-600 text-white" : "bg-gray-800 text-gray-500"}`}>2</div>
            <span className="text-xs hidden sm:inline">Persistencia</span>
          </div>
          <div className={`flex-1 h-0.5 mx-3 ${step >= 3 ? "bg-emerald-500" : "bg-gray-800"}`}></div>
          <div className={`flex items-center gap-2 ${step >= 3 ? "text-emerald-400 font-bold" : "text-gray-600"}`}>
            <div className={`w-7 h-7 rounded-full flex items-center justify-center text-xs font-mono ${step >= 3 ? "bg-emerald-500 text-white" : "bg-gray-800 text-gray-500"}`}>3</div>
            <span className="text-xs hidden sm:inline">Listo</span>
          </div>
        </div>

        {/* STEP 1: CREATE PROJECT LEADER */}
        {step === 1 && (
          <form onSubmit={handleCreateLeader} className="space-y-4">
            <div className="p-4 bg-indigo-950/20 border border-indigo-900/30 rounded-2xl text-xs text-indigo-300 leading-relaxed mb-4">
              <strong>Mecanismo de Bootstrap Seguro:</strong> El primer Project Leader se crea utilizando almacenamiento local directo de forma independiente, sin requerir un servidor de base de datos externo configurado.
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-gray-300">Nombre completo</label>
                <div className="relative">
                  <User className="w-4 h-4 absolute left-3 top-3 text-gray-500" />
                  <input
                    type="text"
                    required
                    placeholder="Ej. Admin Principal"
                    value={leaderForm.fullName}
                    onChange={e => setLeaderForm({ ...leaderForm, fullName: e.target.value })}
                    className="w-full bg-gray-950 border border-gray-800 focus:border-indigo-500 rounded-xl pl-9 pr-4 py-2.5 text-xs text-white placeholder-gray-600 focus:outline-none"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-gray-300">Correo electrónico</label>
                <div className="relative">
                  <Mail className="w-4 h-4 absolute left-3 top-3 text-gray-500" />
                  <input
                    type="email"
                    required
                    placeholder="leader@empresa.com"
                    value={leaderForm.email}
                    onChange={e => setLeaderForm({ ...leaderForm, email: e.target.value })}
                    className="w-full bg-gray-950 border border-gray-800 focus:border-indigo-500 rounded-xl pl-9 pr-4 py-2.5 text-xs text-white placeholder-gray-600 focus:outline-none"
                  />
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-gray-300">Contraseña</label>
                <div className="relative">
                  <Key className="w-4 h-4 absolute left-3 top-3 text-gray-500" />
                  <input
                    type="password"
                    required
                    placeholder="••••••••••••"
                    value={leaderForm.password}
                    onChange={e => setLeaderForm({ ...leaderForm, password: e.target.value })}
                    className="w-full bg-gray-950 border border-gray-800 focus:border-indigo-500 rounded-xl pl-9 pr-4 py-2.5 text-xs text-white placeholder-gray-600 focus:outline-none"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-gray-300">Confirmar contraseña</label>
                <div className="relative">
                  <Key className="w-4 h-4 absolute left-3 top-3 text-gray-500" />
                  <input
                    type="password"
                    required
                    placeholder="••••••••••••"
                    value={leaderForm.confirmPassword}
                    onChange={e => setLeaderForm({ ...leaderForm, confirmPassword: e.target.value })}
                    className="w-full bg-gray-950 border border-gray-800 focus:border-indigo-500 rounded-xl pl-9 pr-4 py-2.5 text-xs text-white placeholder-gray-600 focus:outline-none"
                  />
                </div>
              </div>
            </div>

            <p className="text-[10px] text-gray-500">
              * Mínimo 8 caracteres, incluye mayúscula, minúscula, número y carácter especial. El rol asignado será estrictamente <code>project_leader</code>.
            </p>

            {error && (
              <div className="p-3 bg-red-950/40 border border-red-900/50 rounded-xl flex items-center gap-2 text-xs text-red-400">
                <AlertCircle className="w-4 h-4 flex-shrink-0" /> {error}
              </div>
            )}

            {success && (
              <div className="p-3 bg-emerald-950/40 border border-emerald-900/50 rounded-xl flex items-center gap-2 text-xs text-emerald-400">
                <CheckCircle2 className="w-4 h-4 flex-shrink-0" /> {success}
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="w-full bg-indigo-600 hover:bg-indigo-500 text-white font-semibold text-xs py-3 rounded-xl flex items-center justify-center gap-2 transition duration-150 cursor-pointer disabled:opacity-50"
            >
              {loading ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" /> Creando Project Leader...
                </>
              ) : (
                <>
                  Crear Project Leader e Iniciar Configuración <ArrowRight className="w-4 h-4" />
                </>
              )}
            </button>
          </form>
        )}

        {/* STEP 2: SELECT & CONFIGURE PERSISTENCE */}
        {step === 2 && (
          <div className="space-y-5">
            <div>
              <h3 className="text-sm font-bold text-gray-200 mb-1">¿Cómo quieres almacenar los datos de DevWorkspace?</h3>
              <p className="text-xs text-gray-400">Selecciona el motor de persistencia para la aplicación. DevWorkspace no exige una base de datos externa para funcionar.</p>
            </div>

            {/* Storage Selector Cards */}
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
              {[
                { id: "local", name: "Local Integrado", desc: "JSON / SQLite local", icon: HardDrive },
                { id: "sqlite", name: "SQLite", desc: "Archivo embebido", icon: Database },
                { id: "mysql", name: "MySQL", desc: "Servidor externo", icon: Server },
                { id: "mariadb", name: "MariaDB", desc: "Servidor externo", icon: Server },
                { id: "postgres", name: "PostgreSQL", desc: "Servidor externo", icon: Server }
              ].map(opt => {
                const Icon = opt.icon;
                const isSelected = storageProvider === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => {
                      setStorageProvider(opt.id as any);
                      if (opt.id === "postgres" && storageForm.port === "3306") {
                        setStorageForm({ ...storageForm, port: "5432", user: "postgres" });
                      } else if ((opt.id === "mysql" || opt.id === "mariadb") && storageForm.port === "5432") {
                        setStorageForm({ ...storageForm, port: "3306", user: "root" });
                      }
                    }}
                    className={`p-3 rounded-xl border text-left flex flex-col justify-between transition cursor-pointer ${
                      isSelected 
                        ? "bg-indigo-600/20 border-indigo-500 text-white ring-1 ring-indigo-500" 
                        : "bg-gray-950 border-gray-800 text-gray-400 hover:border-gray-700"
                    }`}
                  >
                    <Icon className={`w-4 h-4 mb-2 ${isSelected ? "text-indigo-400" : "text-gray-500"}`} />
                    <div>
                      <div className="text-xs font-bold leading-snug">{opt.name}</div>
                      <div className="text-[9px] text-gray-500">{opt.desc}</div>
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Config Fields based on provider */}
            {(storageProvider === "mysql" || storageProvider === "mariadb" || storageProvider === "postgres") && (
              <div className="p-4 bg-gray-950 border border-gray-800 rounded-2xl space-y-3">
                <div className="text-xs font-semibold text-gray-300">Parámetros del Servidor {storageProvider.toUpperCase()}</div>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-[10px] text-gray-400 mb-1">Host</label>
                    <input
                      type="text"
                      value={storageForm.host}
                      onChange={e => setStorageForm({ ...storageForm, host: e.target.value })}
                      className="w-full bg-gray-900 border border-gray-800 rounded-lg px-3 py-1.5 text-xs text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] text-gray-400 mb-1">Puerto</label>
                    <input
                      type="text"
                      value={storageForm.port}
                      onChange={e => setStorageForm({ ...storageForm, port: e.target.value })}
                      className="w-full bg-gray-900 border border-gray-800 rounded-lg px-3 py-1.5 text-xs text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] text-gray-400 mb-1">Base de Datos</label>
                    <input
                      type="text"
                      value={storageForm.database}
                      onChange={e => setStorageForm({ ...storageForm, database: e.target.value })}
                      className="w-full bg-gray-900 border border-gray-800 rounded-lg px-3 py-1.5 text-xs text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] text-gray-400 mb-1">Usuario</label>
                    <input
                      type="text"
                      value={storageForm.user}
                      onChange={e => setStorageForm({ ...storageForm, user: e.target.value })}
                      className="w-full bg-gray-900 border border-gray-800 rounded-lg px-3 py-1.5 text-xs text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] text-gray-400 mb-1">Contraseña</label>
                    <input
                      type="password"
                      placeholder="••••••••"
                      value={storageForm.password}
                      onChange={e => setStorageForm({ ...storageForm, password: e.target.value })}
                      className="w-full bg-gray-900 border border-gray-800 rounded-lg px-3 py-1.5 text-xs text-white"
                    />
                  </div>
                </div>
              </div>
            )}

            {storageProvider === "sqlite" && (
              <div className="p-4 bg-gray-950 border border-gray-800 rounded-2xl space-y-2">
                <label className="block text-xs font-semibold text-gray-300">Ubicación del archivo SQLite</label>
                <input
                  type="text"
                  value={storageForm.filePath}
                  onChange={e => setStorageForm({ ...storageForm, filePath: e.target.value })}
                  className="w-full bg-gray-900 border border-gray-800 rounded-lg px-3 py-2 text-xs text-white font-mono"
                />
              </div>
            )}

            {storageProvider === "local" && (
              <div className="p-4 bg-emerald-950/20 border border-emerald-900/30 rounded-2xl text-xs text-emerald-300 leading-relaxed">
                <strong>Modo Integrado Autónomo:</strong> DevWorkspace funcionará en modo de almacenamiento local seguro sin dependencias externas. Se mantendrá la persistencia completa de usuarios, proyectos, tareas y configuraciones.
              </div>
            )}

            {error && (
              <div className="p-3 bg-red-950/40 border border-red-900/50 rounded-xl flex items-center gap-2 text-xs text-red-400">
                <AlertCircle className="w-4 h-4 flex-shrink-0" /> {error}
              </div>
            )}

            {testSuccess && (
              <div className="p-3 bg-emerald-950/40 border border-emerald-900/50 rounded-xl flex items-center gap-2 text-xs text-emerald-400 font-medium">
                <Check className="w-4 h-4 text-emerald-400 flex-shrink-0" /> {testSuccess}
              </div>
            )}

            {success && (
              <div className="p-3 bg-indigo-950/40 border border-indigo-900/50 rounded-xl flex items-center gap-2 text-xs text-indigo-300">
                <CheckCircle2 className="w-4 h-4 flex-shrink-0" /> {success}
              </div>
            )}

            <div className="flex flex-col sm:flex-row items-center gap-3 pt-2">
              <button
                type="button"
                onClick={handleTestConnection}
                disabled={loading}
                className="w-full sm:w-auto bg-gray-800 hover:bg-gray-700 text-gray-200 text-xs font-semibold px-5 py-2.5 rounded-xl border border-gray-700 transition cursor-pointer disabled:opacity-50"
              >
                {loading ? <Loader2 className="w-3.5 h-3.5 animate-spin inline" /> : "Test Connection"}
              </button>

              <button
                type="button"
                onClick={handleInitializeStorage}
                disabled={loading}
                className="w-full sm:flex-1 bg-emerald-600 hover:bg-emerald-500 text-white font-semibold text-xs py-2.5 rounded-xl flex items-center justify-center gap-2 transition cursor-pointer disabled:opacity-50"
              >
                {loading ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" /> Inicializando Storage...
                  </>
                ) : (
                  <>
                    Initialize DevWorkspace <CheckCircle2 className="w-4 h-4" />
                  </>
                )}
              </button>
            </div>
          </div>
        )}

        {/* STEP 3: SETUP READY */}
        {step === 3 && (
          <div className="text-center py-8 space-y-4">
            <div className="w-16 h-16 bg-emerald-500/10 text-emerald-400 rounded-full flex items-center justify-center mx-auto border border-emerald-500/20">
              <CheckCircle2 className="w-8 h-8" />
            </div>
            <h2 className="text-xl font-bold text-white">¡Configuración Finalizada con Éxito!</h2>
            <p className="text-xs text-gray-400 max-w-sm mx-auto">
              El Project Leader ha sido creado y la persistencia ha sido migrada correctamente. Redirigiendo al panel de control...
            </p>
          </div>
        )}
      </motion.div>
    </div>
  );
};
