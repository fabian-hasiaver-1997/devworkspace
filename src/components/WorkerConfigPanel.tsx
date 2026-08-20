import React, { useState, useEffect } from "react";
import { Settings, Save, User, Github, Gitlab, Slack, ArrowLeft, Image as ImageIcon } from "lucide-react";
import { WorkerProfile } from "../types";
import { showSuccessAlert, showErrorAlert } from "../lib/sweetalert";
import { apiFetch } from "../lib/apiClient";

interface WorkerConfigPanelProps {
  worker: WorkerProfile;
  onRefreshState: () => Promise<void>;
  onBack: () => void;
}

const PRESET_AVATARS = [
  "https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=150&auto=format&fit=crop&q=80",
  "https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=150&auto=format&fit=crop&q=80",
  "https://images.unsplash.com/photo-1494790108377-be9c29b29330?w=150&auto=format&fit=crop&q=80",
  "https://images.unsplash.com/photo-1500648767791-00dcc994a43e?w=150&auto=format&fit=crop&q=80",
  "https://images.unsplash.com/photo-1573496359142-b8d87734a5a2?w=150&auto=format&fit=crop&q=80",
  "https://images.unsplash.com/photo-1519085360753-af0119f7cbe7?w=150&auto=format&fit=crop&q=80"
];

const SPECIALTIES = [
  "Frontend Developer",
  "Backend Developer",
  "Fullstack Developer",
  "DevOps Engineer",
  "QA Engineer",
  "UI/UX Designer"
];

export default function WorkerConfigPanel({ worker, onRefreshState, onBack }: WorkerConfigPanelProps) {
  const [name, setName] = useState(worker.name);
  const [githubUsername, setGithubUsername] = useState(worker.githubUsername || "");
  const [gitlabUsername, setGitlabUsername] = useState(worker.gitlabUsername || "");
  const [email, setEmail] = useState(worker.email || "");
  const [slackUsername, setSlackUsername] = useState(worker.slackUsername || "");
  const [avatarUrl, setAvatarUrl] = useState(worker.avatarUrl || "");
  const [specialty, setSpecialty] = useState(worker.specialty || "Fullstack Developer");
  const [status, setStatus] = useState<"available" | "busy" | "away">(worker.status || "available");
  const [favoriteIde, setFavoriteIde] = useState<"vscode" | "cursor" | "webstorm" | "terminal">(worker.favoriteIde || "vscode");
  const [bio, setBio] = useState(worker.bio || "");
  const [saving, setSaving] = useState(false);

  const prevWorkerStr = React.useRef<string>("");

  useEffect(() => {
    const currentWorkerStr = JSON.stringify(worker || {});
    if (prevWorkerStr.current === currentWorkerStr) {
      return;
    }
    prevWorkerStr.current = currentWorkerStr;

    setName(worker.name);
    setGithubUsername(worker.githubUsername || "");
    setGitlabUsername(worker.gitlabUsername || "");
    setEmail(worker.email || "");
    setSlackUsername(worker.slackUsername || "");
    setAvatarUrl(worker.avatarUrl || "");
    setSpecialty(worker.specialty || "Fullstack Developer");
    setStatus(worker.status || "available");
    setFavoriteIde(worker.favoriteIde || "vscode");
    setBio(worker.bio || "");
  }, [worker]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const response = await apiFetch("/api/workers", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...worker,
          name,
          githubUsername,
          gitlabUsername,
          email,
          slackUsername,
          avatarUrl,
          specialty,
          status,
          favoriteIde,
          bio
        })
      });
      if (response.ok) {
        await onRefreshState();
        showSuccessAlert("¡Perfil Actualizado!", "Tus datos se guardaron correctamente en la base de datos.");
      } else {
        showErrorAlert("Error", "No se pudo actualizar el perfil en el servidor.");
      }
    } catch (err) {
      console.error(err);
      showErrorAlert("Error", "Hubo un error de conexión al intentar guardar.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="bg-gray-900 border border-gray-800 rounded-2xl p-6 shadow-xl max-w-2xl mx-auto font-sans">
      <div className="flex items-center justify-between border-b border-gray-800 pb-4 mb-6">
        <div className="flex items-center gap-3">
          <div className="p-2 bg-indigo-600/20 text-indigo-400 rounded-lg">
            <Settings className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-lg font-semibold text-white">Configuración de Perfil</h2>
            <p className="text-xs text-gray-400">Personaliza tus datos, imagen y especialidades.</p>
          </div>
        </div>
        <button
          onClick={onBack}
          className="text-xs text-gray-400 hover:text-white flex items-center gap-1.5 transition cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" /> Volver
        </button>
      </div>

      <form onSubmit={handleSubmit} className="space-y-6">
        {/* Avatar Section */}
        <div className="bg-gray-950 p-4 rounded-xl border border-gray-850/60 space-y-4">
          <div className="flex items-center gap-4">
            <div className="relative">
              <img
                src={avatarUrl || "https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?w=150&auto=format&fit=crop&q=80"}
                alt="Avatar Preview"
                referrerPolicy="no-referrer"
                className="w-16 h-16 rounded-full object-cover border-2 border-indigo-500 shadow-md"
              />
              <div className="absolute -bottom-1 -right-1 bg-indigo-600 text-white rounded-full p-1 border border-gray-900">
                <ImageIcon className="w-3.5 h-3.5" />
              </div>
            </div>
            <div>
              <h4 className="text-xs font-bold text-gray-300 uppercase tracking-wider">Imagen de Perfil</h4>
              <p className="text-[11px] text-gray-500">Selecciona uno de nuestros preajustes o ingresa una URL personalizada.</p>
            </div>
          </div>

          <div className="space-y-3">
            <div className="flex flex-wrap gap-2">
              {PRESET_AVATARS.map((url, idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() => setAvatarUrl(url)}
                  className={`w-10 h-10 rounded-full overflow-hidden border-2 transition ${
                    avatarUrl === url ? "border-indigo-500 scale-110 shadow-lg" : "border-transparent hover:border-gray-700 hover:scale-105"
                  }`}
                >
                  <img src={url} alt={`Preset ${idx + 1}`} referrerPolicy="no-referrer" className="w-full h-full object-cover" />
                </button>
              ))}
            </div>

            <div className="space-y-1">
              <label className="block text-[10px] font-bold text-gray-500 uppercase">O pega un URL de imagen personalizado</label>
              <input
                type="text"
                placeholder="https://ejemplo.com/tu-foto.jpg"
                value={avatarUrl}
                onChange={(e) => setAvatarUrl(e.target.value)}
                className="w-full bg-gray-950 border border-gray-800 rounded px-3 py-1.5 text-xs text-white placeholder-gray-700 focus:outline-none focus:border-indigo-500 font-mono"
              />
            </div>
          </div>
        </div>

        {/* Basic Information and Specialty/Availability */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="space-y-1">
            <label className="block text-[10px] font-bold text-gray-500 uppercase">Nombre Completo</label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full bg-gray-950 border border-gray-800 rounded px-3 py-2 text-xs text-white placeholder-gray-650 focus:outline-none focus:border-indigo-500"
            />
          </div>
          <div className="space-y-1">
            <label className="block text-[10px] font-bold text-gray-500 uppercase">Email</label>
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full bg-gray-950 border border-gray-800 rounded px-3 py-2 text-xs text-white placeholder-gray-650 focus:outline-none focus:border-indigo-500"
            />
          </div>

          <div className="space-y-1">
            <label className="block text-[10px] font-bold text-gray-500 uppercase">Especialidad de Desarrollo</label>
            <select
              value={specialty}
              onChange={(e) => setSpecialty(e.target.value)}
              className="w-full bg-gray-950 border border-gray-800 rounded px-3 py-2 text-xs text-white focus:outline-none focus:border-indigo-500"
            >
              {SPECIALTIES.map((spec) => (
                <option key={spec} value={spec}>
                  {spec}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1">
            <label className="block text-[10px] font-bold text-gray-500 uppercase">Disponibilidad</label>
            <select
              value={status}
              onChange={(e) => setStatus(e.target.value as any)}
              className="w-full bg-gray-950 border border-gray-800 rounded px-3 py-2 text-xs text-white focus:outline-none focus:border-indigo-500"
            >
              <option value="available">Disponible</option>
              <option value="busy">Ocupado</option>
              <option value="away">Ausente</option>
            </select>
          </div>

          <div className="space-y-1">
            <label className="block text-[10px] font-bold text-gray-500 uppercase">IDE Favorito (Deep Linking)</label>
            <select
              value={favoriteIde}
              onChange={(e) => setFavoriteIde(e.target.value as any)}
              className="w-full bg-gray-950 border border-gray-800 rounded px-3 py-2 text-xs text-white focus:outline-none focus:border-indigo-500"
            >
              <option value="vscode">Visual Studio Code (vscode://)</option>
              <option value="cursor">Cursor AI (cursor://)</option>
              <option value="webstorm">WebStorm (jetbrains://)</option>
              <option value="terminal">Terminal / Consola (Comando Git)</option>
            </select>
          </div>

          <div className="space-y-1 md:col-span-2">
            <label className="block text-[10px] font-bold text-gray-500 uppercase">Biografía</label>
            <textarea
              value={bio}
              onChange={(e) => setBio(e.target.value)}
              className="w-full bg-gray-950 border border-gray-800 rounded px-3 py-2 text-xs text-white placeholder-gray-650 focus:outline-none focus:border-indigo-500"
              rows={3}
            />
          </div>
        </div>

        <div className="space-y-4 pt-4 border-t border-gray-800">
            <h4 className="text-xs font-bold text-gray-400 uppercase tracking-wider flex items-center gap-2">
                <Github className="w-4 h-4"/> Integraciones
            </h4>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div className="space-y-1">
                    <label className="block text-[10px] font-bold text-gray-500 uppercase">Usuario de GitHub</label>
                    <input
                    type="text"
                    value={githubUsername}
                    onChange={(e) => setGithubUsername(e.target.value)}
                    className="w-full bg-gray-950 border border-gray-800 rounded px-3 py-2 text-xs text-white placeholder-gray-650 font-mono focus:outline-none focus:border-indigo-500"
                    />
                </div>
                <div className="space-y-1">
                    <label className="block text-[10px] font-bold text-gray-500 uppercase">Usuario de GitLab</label>
                    <input
                    type="text"
                    value={gitlabUsername}
                    onChange={(e) => setGitlabUsername(e.target.value)}
                    className="w-full bg-gray-950 border border-gray-800 rounded px-3 py-2 text-xs text-white placeholder-gray-650 font-mono focus:outline-none focus:border-indigo-500"
                    />
                </div>
                <div className="space-y-1">
                    <label className="block text-[10px] font-bold text-gray-500 uppercase">Usuario de Slack</label>
                    <input
                    type="text"
                    value={slackUsername}
                    onChange={(e) => setSlackUsername(e.target.value)}
                    className="w-full bg-gray-950 border border-gray-800 rounded px-3 py-2 text-xs text-white placeholder-gray-650 font-mono focus:outline-none focus:border-indigo-500"
                    />
                </div>
            </div>
        </div>

        <div className="flex items-center justify-end border-t border-gray-800 pt-5">
          <button
            type="submit"
            disabled={saving}
            className="bg-indigo-600 hover:bg-indigo-500 text-white disabled:bg-gray-800 disabled:text-gray-500 text-xs font-semibold py-2 px-5 rounded-lg flex items-center gap-2 transition cursor-pointer shadow-lg shadow-indigo-600/15"
          >
            {saving ? "Guardando..." : (
              <>
                <Save className="w-4 h-4" /> Guardar Cambios
              </>
            )}
          </button>
        </div>
      </form>
    </div>
  );
}
