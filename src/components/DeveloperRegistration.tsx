import React, { useState, useEffect } from "react";
import { motion } from "motion/react";
import { Code2, AlertCircle, CheckCircle2, Loader2, Key, Mail, User, ShieldAlert, ArrowLeft } from "lucide-react";
import { apiFetch } from "../lib/apiClient";

interface DeveloperRegistrationProps {
  onBackToLogin?: () => void;
  invitationToken?: string;
}

export const DeveloperRegistration: React.FC<DeveloperRegistrationProps> = ({ onBackToLogin, invitationToken: propToken }) => {
  const [formData, setFormData] = useState({
    fullName: "",
    email: "",
    password: "",
    confirmPassword: "",
    specialty: "Fullstack",
    invitationToken: propToken || ""
  });

  const [invitationInfo, setInvitationInfo] = useState<{ valid: boolean; email?: string; error?: string } | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [serverError, setServerError] = useState<string | null>(null);
  const [serverSuccess, setServerSuccess] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    // Extract token from URL search params if provided
    const urlParams = new URLSearchParams(window.location.search);
    const tokenFromUrl = urlParams.get("token");
    const activeToken = propToken || tokenFromUrl;

    if (activeToken) {
      setFormData(prev => ({ ...prev, invitationToken: activeToken }));
      apiFetch(`/api/invitations/verify?token=${activeToken}`)
        .then(res => res.json())
        .then(data => {
          setInvitationInfo(data);
          if (data.email) {
            setFormData(prev => ({ ...prev, email: data.email, invitationToken: activeToken }));
          }
        })
        .catch(e => console.error("Error verifying invitation token:", e));
    }
  }, [propToken]);

  const validate = () => {
    const newErrors: Record<string, string> = {};
    if (formData.fullName.trim().length < 3) newErrors.fullName = "Nombre debe tener al menos 3 caracteres";
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(formData.email)) newErrors.email = "Formato de correo electrónico inválido";
    if (
      formData.password.length < 8 ||
      !/[A-Z]/.test(formData.password) ||
      !/[a-z]/.test(formData.password) ||
      !/[0-9]/.test(formData.password) ||
      !/[^A-Za-z0-9]/.test(formData.password) ||
      /\s/.test(formData.password)
    ) {
      newErrors.password = "Contraseña inválida (mínimo 8 caracteres, mayúscula, minúscula, número, especial, sin espacios)";
    }
    if (formData.password !== formData.confirmPassword) newErrors.confirmPassword = "Las contraseñas no coinciden";
    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setServerError(null);
    setServerSuccess(null);

    if (!validate()) return;

    setLoading(true);
    try {
      const response = await apiFetch("/api/auth/register-developer", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(formData)
      });

      const data = await response.json();

      if (response.ok && data.success) {
        setServerSuccess(data.message || "¡Registro de Developer completado con éxito!");
        setTimeout(() => {
          if (onBackToLogin) onBackToLogin();
        }, 2500);
      } else {
        setServerError(data.error || "No se pudo completar el registro de Developer.");
      }
    } catch (err: any) {
      setServerError("Error de comunicación con el servidor: " + err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#0d1117] flex items-center justify-center p-4 sm:p-6 lg:p-8 font-sans">
      <div className="absolute inset-0 overflow-hidden pointer-events-none opacity-20">
        <div className="absolute top-1/4 left-1/4 w-96 h-96 bg-emerald-600/20 rounded-full blur-3xl animate-pulse"></div>
        <div className="absolute bottom-1/4 right-1/4 w-96 h-96 bg-indigo-600/30 rounded-full blur-3xl animate-pulse delay-700"></div>
      </div>

      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.4 }}
        className="w-full max-w-md bg-gray-900 border border-gray-800 rounded-3xl p-6 sm:p-8 shadow-2xl relative z-10 text-white"
      >
        <div className="text-center space-y-2 mb-6">
          <div className="inline-flex items-center gap-2 px-3 py-1 bg-emerald-950/40 border border-emerald-900/40 text-emerald-400 text-[10px] font-semibold font-mono tracking-wider uppercase rounded-full">
            <Code2 className="w-3.5 h-3.5" /> Portal de Registro de Developer
          </div>
          <h2 className="text-2xl font-black tracking-tight">Registro de Developer</h2>
          <p className="text-xs text-gray-400">Únete al equipo de desarrollo de DevWorkspace</p>
        </div>

        {invitationInfo && (
          <div className={`p-3 rounded-xl mb-4 text-xs font-medium border flex items-center gap-2 ${
            invitationInfo.valid ? "bg-emerald-950/30 border-emerald-900/50 text-emerald-300" : "bg-red-950/30 border-red-900/50 text-red-300"
          }`}>
            {invitationInfo.valid ? <CheckCircle2 className="w-4 h-4 flex-shrink-0" /> : <ShieldAlert className="w-4 h-4 flex-shrink-0" />}
            <span>{invitationInfo.valid ? `Invitación verificada para ${invitationInfo.email}` : invitationInfo.error}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-3.5">
          <div>
            <label className="block text-xs font-semibold text-gray-400 mb-1">Nombre completo</label>
            <div className="relative">
              <User className="w-4 h-4 absolute left-3 top-3 text-gray-500" />
              <input
                type="text"
                required
                placeholder="Ej. Developer Smith"
                value={formData.fullName}
                onChange={e => setFormData({ ...formData, fullName: e.target.value })}
                className="w-full bg-gray-950 border border-gray-800 focus:border-emerald-500 rounded-xl pl-9 pr-4 py-2.5 text-xs text-white placeholder-gray-600 focus:outline-none"
              />
            </div>
            {errors.fullName && <p className="text-red-500 text-[10px] mt-1">{errors.fullName}</p>}
          </div>

          <div>
            <label className="block text-xs font-semibold text-gray-400 mb-1">Correo electrónico</label>
            <div className="relative">
              <Mail className="w-4 h-4 absolute left-3 top-3 text-gray-500" />
              <input
                type="email"
                required
                placeholder="developer@empresa.com"
                value={formData.email}
                readOnly={!!invitationInfo?.email}
                onChange={e => setFormData({ ...formData, email: e.target.value })}
                className="w-full bg-gray-950 border border-gray-800 focus:border-emerald-500 rounded-xl pl-9 pr-4 py-2.5 text-xs text-white placeholder-gray-600 focus:outline-none read-only:opacity-75"
              />
            </div>
            {errors.email && <p className="text-red-500 text-[10px] mt-1">{errors.email}</p>}
          </div>

          <div>
            <label className="block text-xs font-semibold text-gray-400 mb-1">Especialidad</label>
            <select
              value={formData.specialty}
              onChange={e => setFormData({ ...formData, specialty: e.target.value })}
              className="w-full bg-gray-950 border border-gray-800 focus:border-emerald-500 rounded-xl px-4 py-2.5 text-xs text-white focus:outline-none"
            >
              <option value="Fullstack">Fullstack Developer</option>
              <option value="Frontend">Frontend Specialist</option>
              <option value="Backend">Backend & Databases</option>
              <option value="DevOps">DevOps & Cloud</option>
              <option value="QA / Testing">QA & Automation</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-gray-400 mb-1">Contraseña</label>
            <div className="relative">
              <Key className="w-4 h-4 absolute left-3 top-3 text-gray-500" />
              <input
                type="password"
                required
                placeholder="••••••••••••"
                value={formData.password}
                onChange={e => setFormData({ ...formData, password: e.target.value })}
                className="w-full bg-gray-950 border border-gray-800 focus:border-emerald-500 rounded-xl pl-9 pr-4 py-2.5 text-xs text-white placeholder-gray-600 focus:outline-none"
              />
            </div>
            {errors.password && <p className="text-red-500 text-[10px] mt-1">{errors.password}</p>}
          </div>

          <div>
            <label className="block text-xs font-semibold text-gray-400 mb-1">Confirmar contraseña</label>
            <div className="relative">
              <Key className="w-4 h-4 absolute left-3 top-3 text-gray-500" />
              <input
                type="password"
                required
                placeholder="••••••••••••"
                value={formData.confirmPassword}
                onChange={e => setFormData({ ...formData, confirmPassword: e.target.value })}
                className="w-full bg-gray-950 border border-gray-800 focus:border-emerald-500 rounded-xl pl-9 pr-4 py-2.5 text-xs text-white placeholder-gray-600 focus:outline-none"
              />
            </div>
            {errors.confirmPassword && <p className="text-red-500 text-[10px] mt-1">{errors.confirmPassword}</p>}
          </div>

          {serverError && (
            <div className="p-3 bg-red-950/40 border border-red-900/50 rounded-xl flex items-start gap-2 text-[11px] text-red-400 leading-relaxed">
              <AlertCircle className="w-4 h-4 text-red-400 flex-shrink-0 mt-0.5" />
              <span>{serverError}</span>
            </div>
          )}

          {serverSuccess && (
            <div className="p-3 bg-emerald-950/40 border border-emerald-900/50 rounded-xl flex items-start gap-2 text-[11px] text-emerald-400 leading-relaxed">
              <CheckCircle2 className="w-4 h-4 text-emerald-400 flex-shrink-0 mt-0.5" />
              <span>{serverSuccess}</span>
            </div>
          )}

          <button
            type="submit"
            disabled={loading || !!serverSuccess}
            className="w-full bg-emerald-600 hover:bg-emerald-500 text-white font-semibold text-xs py-2.5 rounded-xl flex items-center justify-center gap-1.5 transition duration-150 cursor-pointer disabled:opacity-50"
          >
            {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : "Registrarse como Developer"}
          </button>

          {onBackToLogin && (
            <button
              type="button"
              onClick={onBackToLogin}
              className="w-full bg-transparent hover:bg-gray-800 text-gray-400 text-xs py-2 rounded-xl flex items-center justify-center gap-1 transition cursor-pointer mt-2"
            >
              <ArrowLeft className="w-3.5 h-3.5" /> Volver al Login
            </button>
          )}
        </form>
      </motion.div>
    </div>
  );
};
