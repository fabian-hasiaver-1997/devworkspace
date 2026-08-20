import React, { useState } from 'react';
import { motion } from 'motion/react';
import { Code2, AlertCircle, CheckCircle2, Loader2 } from 'lucide-react';
import { apiFetch } from '../lib/apiClient';

interface RegistrationFormProps {
  onBackToLogin?: () => void;
}

export const RegistrationForm: React.FC<RegistrationFormProps> = ({ onBackToLogin }) => {
  const [formData, setFormData] = useState({
    fullName: '',
    email: '',
    password: '',
    confirmPassword: '',
    role: 'developer' as 'project_leader' | 'developer'
  });

  const [errors, setErrors] = useState<Record<string, string>>({});
  const [serverError, setServerError] = useState<string | null>(null);
  const [serverSuccess, setServerSuccess] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const validate = () => {
    const newErrors: Record<string, string> = {};
    if (formData.fullName.length < 3 || formData.fullName.length > 100) newErrors.fullName = 'Nombre debe tener entre 3 y 100 caracteres';
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(formData.email)) newErrors.email = 'Formato de correo inválido';
    if (formData.password.length < 8 || formData.password.length > 64 || !/[A-Z]/.test(formData.password) || !/[a-z]/.test(formData.password) || !/[0-9]/.test(formData.password) || !/[^A-Za-z0-9]/.test(formData.password) || /\s/.test(formData.password)) {
      newErrors.password = 'Contraseña inválida (mínimo 8 caracteres, mayúscula, minúscula, número, especial, sin espacios)';
    }
    if (formData.password !== formData.confirmPassword) newErrors.confirmPassword = 'Las contraseñas no coinciden';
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
      const response = await apiFetch('/api/auth/register', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(formData)
      });
      
      const data = await response.json();
      
      if (response.ok && data.success) {
          setServerSuccess('¡Registro completado con éxito en la base de datos! Redirigiendo al login...');
          // Redirect to login after 2 seconds
          setTimeout(() => {
            if (onBackToLogin) onBackToLogin();
          }, 2500);
      } else {
          setServerError(data.error || 'No se pudo completar el registro.');
      }
    } catch (err: any) {
      console.error("Error registering user:", err);
      setServerError("Error de comunicación con el servidor. Asegúrate de que el servidor esté activo.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#0d1117] flex items-center justify-center p-4 sm:p-6 lg:p-8 font-sans">
      <div className="absolute inset-0 overflow-hidden pointer-events-none opacity-20">
        <div className="absolute top-1/4 left-1/4 w-96 h-96 bg-indigo-600/30 rounded-full blur-3xl animate-pulse"></div>
        <div className="absolute bottom-1/4 right-1/4 w-96 h-96 bg-emerald-600/20 rounded-full blur-3xl animate-pulse delay-700"></div>
      </div>

      <motion.div 
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.4 }}
        className="w-full max-w-md bg-gray-900 border border-gray-800 rounded-2xl sm:rounded-3xl p-5 sm:p-8 shadow-2xl relative z-10"
      >
        {/* Header branding */}
        <div className="text-center space-y-2 mb-6 sm:mb-8">
          <div className="inline-flex items-center gap-2 px-3 py-1 bg-indigo-950/40 rounded-full border border-indigo-900/40 text-indigo-400 text-[10px] font-semibold font-mono tracking-wider uppercase">
            <Code2 className="w-3.5 h-3.5" /> Portal de Registro AutoFlow
          </div>
          <h2 className="text-xl sm:text-2xl font-black text-white tracking-tight">DEVWORKSPACE</h2>
          <p className="text-[11px] sm:text-xs text-gray-400">Automatización Inteligente de Ramas de GitHub y Trello</p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-1.5">
            <label className="block text-xs font-semibold text-gray-400">Nombre completo</label>
            <input type="text" className="w-full bg-gray-950 border border-gray-800 focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 rounded-xl px-4 py-2.5 text-xs text-white placeholder-gray-600 focus:outline-none" onChange={e => setFormData({...formData, fullName: e.target.value})} />
            {errors.fullName && <p className="text-red-500 text-[10px]">{errors.fullName}</p>}
          </div>

          <div className="space-y-1.5">
            <label className="block text-xs font-semibold text-gray-400">Correo electrónico</label>
            <input type="email" className="w-full bg-gray-950 border border-gray-800 focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 rounded-xl px-4 py-2.5 text-xs text-white placeholder-gray-600 focus:outline-none" onChange={e => setFormData({...formData, email: e.target.value})} />
            {errors.email && <p className="text-red-500 text-[10px]">{errors.email}</p>}
          </div>

          <div className="space-y-1.5">
            <label className="block text-xs font-semibold text-gray-400">Contraseña</label>
            <input type="password" className="w-full bg-gray-950 border border-gray-800 focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 rounded-xl px-4 py-2.5 text-xs text-white placeholder-gray-600 focus:outline-none" onChange={e => setFormData({...formData, password: e.target.value})} />
            {errors.password && <p className="text-red-500 text-[10px]">{errors.password}</p>}
          </div>

          <div className="space-y-1.5">
            <label className="block text-xs font-semibold text-gray-400">Confirmar contraseña</label>
            <input type="password" className="w-full bg-gray-950 border border-gray-800 focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 rounded-xl px-4 py-2.5 text-xs text-white placeholder-gray-600 focus:outline-none" onChange={e => setFormData({...formData, confirmPassword: e.target.value})} />
            {errors.confirmPassword && <p className="text-red-500 text-[10px]">{errors.confirmPassword}</p>}
          </div>

          <div className="space-y-1.5">
            <label className="block text-xs font-semibold text-gray-400">Rol</label>
            <select className="w-full bg-gray-950 border border-gray-800 focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 rounded-xl px-4 py-2.5 text-xs text-white focus:outline-none" onChange={e => setFormData({...formData, role: e.target.value as any})}>
              <option value="developer">Developer</option>
              <option value="project_leader">Project Leader</option>
            </select>
          </div>
          
          {serverError && (
            <div className="p-3 bg-red-950/40 border border-red-900/50 rounded-xl flex items-start gap-2 text-[11px] text-red-400 leading-relaxed">
              <AlertCircle className="w-4 h-4 text-red-400 flex-shrink-0 mt-0.5" />
              <span>{serverError}</span>
            </div>
          )}

          {serverSuccess && (
            <div className="p-3 bg-emerald-950/40 border border-emerald-900/50 rounded-xl flex items-start gap-2 text-[11px] text-emerald-400 leading-relaxed">
              <CheckCircle2 className="w-4 h-4 text-emerald-450 flex-shrink-0 mt-0.5" />
              <span>{serverSuccess}</span>
            </div>
          )}

          <button 
            type="submit" 
            disabled={loading || !!serverSuccess}
            className="w-full bg-indigo-600 hover:bg-indigo-500 text-white font-semibold text-xs py-2.5 rounded-xl flex items-center justify-center gap-1.5 transition duration-150 shadow-lg shadow-indigo-600/15 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {loading ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" /> Registrando...
              </>
            ) : (
              "Registrarse"
            )}
          </button>
          
          {onBackToLogin && (
            <button 
              type="button" 
              disabled={loading}
              onClick={onBackToLogin} 
              className="w-full bg-transparent hover:bg-gray-800 text-gray-400 hover:text-white border border-gray-800 text-xs py-2.5 rounded-xl flex items-center justify-center gap-1.5 transition duration-150 cursor-pointer mt-2 disabled:opacity-50 disabled:cursor-not-allowed"
            >
              ¿Ya tienes cuenta? Inicia sesión
            </button>
          )}
        </form>
      </motion.div>
    </div>
  );
};
