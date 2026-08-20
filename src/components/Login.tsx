import React, { useState, useEffect } from "react";
import { 
  Lock, 
  Mail, 
  LogIn, 
  AlertCircle, 
  Code2,
  Loader2,
  Key,
  ShieldAlert,
  ArrowLeft,
  CheckCircle2,
  Inbox,
  RefreshCw,
  MailOpen,
  Eye,
  EyeOff
} from "lucide-react";
import { motion, AnimatePresence } from "motion/react";
import { WorkerProfile, AppConfig } from "../types";
import Swal from "sweetalert2";
import { apiFetch } from "../lib/apiClient";

interface LoginProps {
  workers: WorkerProfile[];
  config: AppConfig;
  onLoginSuccess: (session: { role: "leader" | "worker"; workerId?: string; token?: string }) => void;
  setIsRegistering: (isRegistering: boolean) => void;
}

export interface EmailOutboxItem {
  id: string;
  to: string;
  subject: string;
  text: string;
  html: string;
  sentAt: string;
}

export default function Login({ onLoginSuccess, setIsRegistering }: LoginProps) {
  // Login states
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  // Recovery States
  const [recoveryStep, setRecoveryStep] = useState<"login" | "forgot" | "reset">("login");
  const [recoveryEmail, setRecoveryEmail] = useState("");
  const [token, setToken] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);

  // Email Outbox audit state
  const [outboxEmails, setOutboxEmails] = useState<EmailOutboxItem[]>([]);
  const [isInboxOpen, setIsInboxOpen] = useState(false);
  const [selectedMail, setSelectedMail] = useState<EmailOutboxItem | null>(null);
  const [isRefreshingInbox, setIsRefreshingInbox] = useState(false);

  const fetchOutboxEmails = async () => {
    try {
      setIsRefreshingInbox(true);
      const res = await apiFetch("/api/email-outbox");
      const contentType = res.headers.get("content-type");
      if (res.ok && contentType && contentType.includes("application/json")) {
        const data = await res.json();
        if (data.success) {
          setOutboxEmails(data.emails.reverse()); // Show newest first
        }
      }
    } catch (e) {
      console.error("Error fetching outbox emails:", e);
    } finally {
      setIsRefreshingInbox(false);
    }
  };

  useEffect(() => {
    fetchOutboxEmails();
    const interval = setInterval(fetchOutboxEmails, 5000);
    return () => clearInterval(interval);
  }, []);

  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);

    if (!email.trim() || !password) {
      setError("Por favor completa todos los campos.");
      setLoading(false);
      return;
    }

    try {
      const response = await apiFetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: email.trim(),
          password: password,
        }),
      });

      const data = await response.json();

      if (response.ok && data.success) {
        const mappedRole = data.user.role === "project_leader" ? "leader" : "worker";
        if (data.token) {
          sessionStorage.setItem("autoflow_token", data.token);
        }
        onLoginSuccess({
          role: mappedRole,
          workerId: mappedRole === "worker" ? data.user.id : undefined,
          token: data.token
        });
      } else {
        setError(data.error || "Credenciales incorrectas. Intenta de nuevo.");
      }
    } catch (err) {
      console.error("Error logging in:", err);
      setError("Error de conexión con el servidor.");
    } finally {
      setLoading(false);
    }
  };

  const handleForgotPasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);

    if (!recoveryEmail.trim()) {
      setError("Por favor ingresa tu correo electrónico.");
      setLoading(false);
      return;
    }

    try {
      const res = await apiFetch("/api/auth/forgot-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: recoveryEmail.trim() })
      });

      const data = await res.json();

      if (res.ok && data.success) {
        Swal.fire({
          icon: "success",
          title: "Código Enviado",
          text: "Hemos enviado un código de recuperación de 6 dígitos a tu correo. Por favor, revisa tu bandeja de entrada.",
          background: "#111827",
          color: "#fff",
          confirmButtonColor: "#4f46e5"
        });
        setRecoveryStep("reset");
      } else {
        setError(data.error || "Error al solicitar la recuperación.");
      }
    } catch (err) {
      console.error(err);
      setError("Error de conexión con el servidor.");
    } finally {
      setLoading(false);
    }
  };

  const handleResetPasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);

    if (!token.trim() || !newPassword || !confirmPassword) {
      setError("Por favor completa todos los campos.");
      setLoading(false);
      return;
    }

    if (newPassword !== confirmPassword) {
      setError("Las contraseñas no coinciden.");
      setLoading(false);
      return;
    }

    if (newPassword.length < 6) {
      setError("La contraseña debe tener al menos 6 caracteres.");
      setLoading(false);
      return;
    }

    try {
      const res = await apiFetch("/api/auth/reset-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: recoveryEmail.trim(),
          token: token.trim(),
          newPassword
        })
      });

      const data = await res.json();

      if (res.ok && data.success) {
        Swal.fire({
          icon: "success",
          title: "¡Contraseña Actualizada!",
          text: "Tu contraseña ha sido actualizada con éxito. Ya puedes iniciar sesión.",
          background: "#111827",
          color: "#fff",
          confirmButtonColor: "#10b981"
        });
        setEmail(recoveryEmail);
        setRecoveryStep("login");
        // Clear forms
        setToken("");
        setNewPassword("");
        setConfirmPassword("");
      } else {
        setError(data.error || "Código incorrecto o vencido.");
      }
    } catch (err) {
      console.error(err);
      setError("Error de conexión con el servidor.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#0d1117] flex flex-col items-center justify-center p-4 sm:p-6 lg:p-8 font-sans relative">
      <div className="absolute inset-0 overflow-hidden pointer-events-none opacity-20">
        <div className="absolute top-1/4 left-1/4 w-96 h-96 bg-indigo-600/30 rounded-full blur-3xl animate-pulse"></div>
        <div className="absolute bottom-1/4 right-1/4 w-96 h-96 bg-emerald-600/20 rounded-full blur-3xl animate-pulse delay-700"></div>
      </div>

      <div className="w-full max-w-md relative z-10 space-y-6">
        <AnimatePresence mode="wait">
          {recoveryStep === "login" && (
            <motion.div 
              key="login"
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              transition={{ duration: 0.25 }}
              className="bg-gray-900 border border-gray-800 rounded-2xl sm:rounded-3xl p-6 sm:p-8 shadow-2xl"
            >
              {/* Header branding */}
              <div className="text-center space-y-2 mb-6 sm:mb-8">
                <div className="inline-flex items-center gap-2 px-3 py-1 bg-indigo-950/40 rounded-full border border-indigo-900/40 text-indigo-400 text-[10px] font-semibold font-mono tracking-wider uppercase">
                  <Code2 className="w-3.5 h-3.5" /> Portal de Acceso AutoFlow
                </div>
                <h2 className="text-xl sm:text-2xl font-black text-white tracking-tight">DEVWORKSPACE</h2>
                <p className="text-[11px] sm:text-xs text-gray-400">Automatización Inteligente de Ramas de GitHub y Trello</p>
              </div>

              <form onSubmit={handleLoginSubmit} className="space-y-4">
                <div className="space-y-1.5">
                  <label className="block text-xs font-semibold text-gray-400">Correo Electrónico</label>
                  <div className="relative">
                    <Mail className="w-4 h-4 text-gray-500 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="Ej: usuario@empresa.com"
                      className="w-full bg-gray-950 border border-gray-800 focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 rounded-xl pl-9 pr-4 py-2.5 text-xs text-white placeholder-gray-600 focus:outline-none"
                    />
                  </div>
                </div>

                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <label className="block text-xs font-semibold text-gray-400">Contraseña</label>
                    <button 
                      type="button"
                      onClick={() => {
                        setRecoveryEmail(email);
                        setError(null);
                        setRecoveryStep("forgot");
                      }}
                      className="text-[10px] text-indigo-400 hover:text-indigo-300 transition hover:underline"
                    >
                      ¿Olvidaste tu contraseña?
                    </button>
                  </div>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-gray-500 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="password"
                      required
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Ingresa tu contraseña"
                      className="w-full bg-gray-950 border border-gray-800 focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 rounded-xl pl-9 pr-4 py-2.5 text-xs text-white placeholder-gray-600 focus:outline-none"
                    />
                  </div>
                </div>

                {error && (
                  <div className="p-3 bg-red-950/40 border border-red-900/50 rounded-xl flex items-start gap-2 text-[11px] text-red-400 leading-relaxed animate-shake">
                    <AlertCircle className="w-4 h-4 text-red-400 flex-shrink-0 mt-0.5" />
                    <span>{error}</span>
                  </div>
                )}

                <button
                  type="submit"
                  disabled={loading}
                  className="w-full bg-indigo-600 hover:bg-indigo-500 text-white font-semibold text-xs py-2.5 rounded-xl flex items-center justify-center gap-1.5 transition duration-150 shadow-lg shadow-indigo-600/15 mt-2 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {loading ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" /> Verificando...
                    </>
                  ) : (
                    <>
                      <LogIn className="w-4 h-4" /> Iniciar Sesión
                    </>
                  )}
                </button>

                <div className="text-center pt-2">
                  <button 
                    type="button" 
                    onClick={() => setIsRegistering(true)}
                    className="text-xs text-indigo-400 hover:text-indigo-300 transition bg-transparent border-none cursor-pointer"
                  >
                    ¿No tienes cuenta? Regístrate aquí
                  </button>
                </div>
              </form>
            </motion.div>
          )}

          {recoveryStep === "forgot" && (
            <motion.div 
              key="forgot"
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="bg-gray-900 border border-gray-800 rounded-2xl sm:rounded-3xl p-6 sm:p-8 shadow-2xl"
            >
              <div className="text-center space-y-2 mb-6 sm:mb-8">
                <div className="inline-flex items-center gap-2 px-3 py-1 bg-amber-950/40 rounded-full border border-amber-900/40 text-amber-400 text-[10px] font-semibold font-mono tracking-wider uppercase">
                  <Key className="w-3.5 h-3.5" /> Recuperación de Cuenta
                </div>
                <h2 className="text-xl font-black text-white tracking-tight">Restablecer Contraseña</h2>
                <p className="text-[11px] sm:text-xs text-gray-400">Ingresa tu correo para recibir un código de un solo uso.</p>
              </div>

              <form onSubmit={handleForgotPasswordSubmit} className="space-y-4">
                <div className="space-y-1.5">
                  <label className="block text-xs font-semibold text-gray-400">Correo Registrado</label>
                  <div className="relative">
                    <Mail className="w-4 h-4 text-gray-500 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="email"
                      required
                      value={recoveryEmail}
                      onChange={(e) => setRecoveryEmail(e.target.value)}
                      placeholder="Ej: usuario@empresa.com"
                      className="w-full bg-gray-950 border border-gray-800 focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 rounded-xl pl-9 pr-4 py-2.5 text-xs text-white placeholder-gray-600 focus:outline-none"
                    />
                  </div>
                </div>

                {error && (
                  <div className="p-3 bg-red-950/40 border border-red-900/50 rounded-xl flex items-start gap-2 text-[11px] text-red-400 leading-relaxed">
                    <AlertCircle className="w-4 h-4 text-red-400 flex-shrink-0 mt-0.5" />
                    <span>{error}</span>
                  </div>
                )}

                <button
                  type="submit"
                  disabled={loading}
                  className="w-full bg-indigo-600 hover:bg-indigo-500 text-white font-semibold text-xs py-2.5 rounded-xl flex items-center justify-center gap-1.5 transition duration-150 shadow-lg shadow-indigo-600/15 cursor-pointer disabled:opacity-50"
                >
                  {loading ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" /> Procesando...
                    </>
                  ) : (
                    "Enviar Código de Recuperación"
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setError(null);
                    setRecoveryStep("login");
                  }}
                  className="w-full border border-gray-800 hover:border-gray-750 text-gray-450 hover:text-white transition duration-150 py-2.5 rounded-xl text-xs flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <ArrowLeft className="w-3.5 h-3.5" /> Volver al Inicio de Sesión
                </button>
              </form>
            </motion.div>
          )}

          {recoveryStep === "reset" && (
            <motion.div 
              key="reset"
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="bg-gray-900 border border-gray-800 rounded-2xl sm:rounded-3xl p-6 sm:p-8 shadow-2xl"
            >
              <div className="text-center space-y-2 mb-6 sm:mb-8">
                <div className="inline-flex items-center gap-2 px-3 py-1 bg-emerald-950/40 rounded-full border border-emerald-900/40 text-emerald-400 text-[10px] font-semibold font-mono tracking-wider uppercase">
                  <CheckCircle2 className="w-3.5 h-3.5" /> Código Enviado
                </div>
                <h2 className="text-xl font-black text-white tracking-tight">Establecer Nueva Contraseña</h2>
                <p className="text-[11px] sm:text-xs text-gray-400">Ingresa el código de 6 dígitos enviado y tu nueva clave.</p>
              </div>

              <form onSubmit={handleResetPasswordSubmit} className="space-y-4">
                <div className="space-y-1.5">
                  <label className="block text-xs font-semibold text-gray-400">Código de 6 dígitos</label>
                  <div className="relative">
                    <Key className="w-4 h-4 text-gray-500 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      required
                      maxLength={6}
                      value={token}
                      onChange={(e) => setToken(e.target.value.replace(/\D/g, ""))}
                      placeholder="Ej: 123456"
                      className="w-full bg-gray-950 border border-gray-800 focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 rounded-xl pl-9 pr-4 py-2.5 text-xs text-white placeholder-gray-600 focus:outline-none font-mono tracking-[4px] text-center font-bold"
                    />
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label className="block text-xs font-semibold text-gray-400">Nueva Contraseña</label>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-gray-500 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type={showPassword ? "text" : "password"}
                      required
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                      placeholder="Mínimo 6 caracteres"
                      className="w-full bg-gray-950 border border-gray-800 focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 rounded-xl pl-9 pr-10 py-2.5 text-xs text-white placeholder-gray-600 focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword(!showPassword)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-500 hover:text-gray-300"
                    >
                      {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label className="block text-xs font-semibold text-gray-400">Confirmar Contraseña</label>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-gray-500 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type={showPassword ? "text" : "password"}
                      required
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      placeholder="Repite tu contraseña"
                      className="w-full bg-gray-950 border border-gray-800 focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 rounded-xl pl-9 pr-4 py-2.5 text-xs text-white placeholder-gray-600 focus:outline-none"
                    />
                  </div>
                </div>

                {error && (
                  <div className="p-3 bg-red-950/40 border border-red-900/50 rounded-xl flex items-start gap-2 text-[11px] text-red-400 leading-relaxed">
                    <AlertCircle className="w-4 h-4 text-red-400 flex-shrink-0 mt-0.5" />
                    <span>{error}</span>
                  </div>
                )}

                <button
                  type="submit"
                  disabled={loading}
                  className="w-full bg-emerald-600 hover:bg-emerald-500 text-white font-semibold text-xs py-2.5 rounded-xl flex items-center justify-center gap-1.5 transition duration-150 shadow-lg shadow-emerald-600/15 cursor-pointer disabled:opacity-50"
                >
                  {loading ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" /> Actualizando...
                    </>
                  ) : (
                    "Confirmar Cambio de Contraseña"
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setError(null);
                    setRecoveryStep("login");
                  }}
                  className="w-full border border-gray-800 hover:border-gray-750 text-gray-450 hover:text-white transition duration-150 py-2.5 rounded-xl text-xs flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  Cancelar y Volver
                </button>
              </form>
            </motion.div>
          )}
        </AnimatePresence>



      </div>
    </div>
  );
}
