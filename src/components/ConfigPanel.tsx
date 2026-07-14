/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect } from "react";
import { 
  Settings, 
  ToggleLeft, 
  ToggleRight, 
  Github, 
  Gitlab,
  Trello, 
  CheckCircle2, 
  AlertTriangle, 
  Save, 
  HelpCircle, 
  Info,
  Server,
  RefreshCw,
  List,
  Slack
} from "lucide-react";
import { AppConfig } from "../types";

interface ConfigPanelProps {
  config: AppConfig;
  onSave: (newConfig: Partial<AppConfig>) => Promise<boolean>;
}

export default function ConfigPanel({ config, onSave }: ConfigPanelProps) {
  const [gitProvider, setGitProvider] = useState<"github" | "gitlab">(config.gitProvider || "github");
  const [githubToken, setGithubToken] = useState(config.githubToken || "");
  const [githubOwner, setGithubOwner] = useState(config.githubOwner || "");
  const [githubRepo, setGithubRepo] = useState(config.githubRepo || "");
  const [gitlabToken, setGitlabToken] = useState(config.gitlabToken || "");
  const [gitlabOwner, setGitlabOwner] = useState(config.gitlabOwner || "");
  const [gitlabRepo, setGitlabRepo] = useState(config.gitlabRepo || "");
  const [trelloKey, setTrelloKey] = useState(config.trelloKey || "");
  const [trelloToken, setTrelloToken] = useState(config.trelloToken || "");
  const [trelloBoardId, setTrelloBoardId] = useState(config.trelloBoardId || "");
  const [leaderPassword, setLeaderPassword] = useState(config.leaderPassword || "admin");
  const [leaderName, setLeaderName] = useState(config.leaderName || "Líder de Proyecto");
  const [leaderGithubUsername, setLeaderGithubUsername] = useState(config.leaderGithubUsername || "leader-dev");
  const [leaderAvatarUrl, setLeaderAvatarUrl] = useState(config.leaderAvatarUrl || "");
  const [leaderEmail, setLeaderEmail] = useState(config.leaderEmail || "");
  const [leaderBio, setLeaderBio] = useState(config.leaderBio || "");
  const [leaderSlackUsername, setLeaderSlackUsername] = useState(() => {
    const raw = config.leaderSlackUsername || "";
    return raw.startsWith("@") ? raw.substring(1) : raw;
  });
  const [slackBotToken, setSlackBotToken] = useState(config.slackBotToken || "");
  const [slackWebhookUrl, setSlackWebhookUrl] = useState(config.slackWebhookUrl || "");
  
  const [trelloToDoListId, setTrelloToDoListId] = useState(config.trelloToDoListId || "list-todo");
  const [trelloInProgressListId, setTrelloInProgressListId] = useState(config.trelloInProgressListId || "list-inprogress");
  const [trelloDoneListId, setTrelloDoneListId] = useState(config.trelloDoneListId || "list-done");

  useEffect(() => {
    setGitProvider(config.gitProvider || "github");
    setGithubToken(config.githubToken || "");
    setGithubOwner(config.githubOwner || "");
    setGithubRepo(config.githubRepo || "");
    setGitlabToken(config.gitlabToken || "");
    setGitlabOwner(config.gitlabOwner || "");
    setGitlabRepo(config.gitlabRepo || "");
    setTrelloKey(config.trelloKey || "");
    setTrelloToken(config.trelloToken || "");
    setTrelloBoardId(config.trelloBoardId || "");
    setLeaderPassword(config.leaderPassword || "admin");
    setLeaderName(config.leaderName || "Líder de Proyecto");
    setLeaderGithubUsername(config.leaderGithubUsername || "leader-dev");
    setLeaderAvatarUrl(config.leaderAvatarUrl || "");
    setLeaderEmail(config.leaderEmail || "");
    setLeaderBio(config.leaderBio || "");
    const slackUsername = config.leaderSlackUsername || "";
    setLeaderSlackUsername(slackUsername.startsWith("@") ? slackUsername.substring(1) : slackUsername);
    setSlackBotToken(config.slackBotToken || "");
    setSlackWebhookUrl(config.slackWebhookUrl || "");
    setTrelloToDoListId(config.trelloToDoListId || "list-todo");
    setTrelloInProgressListId(config.trelloInProgressListId || "list-inprogress");
    setTrelloDoneListId(config.trelloDoneListId || "list-done");
  }, [config]);

  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<{ type: "success" | "error"; text: string } | null>(null);

  // States for dynamic list helper fetching
  const [fetchedLists, setFetchedLists] = useState<{ id: string; name: string }[]>([]);
  const [fetchingLists, setFetchingLists] = useState(false);
  const [listsError, setListsError] = useState<string | null>(null);
  const [listsSuccessMessage, setListsSuccessMessage] = useState<string | null>(null);

  const handleFetchTrelloLists = async () => {
    setFetchingLists(true);
    setListsError(null);
    setListsSuccessMessage(null);
    try {
      const queryParams = new URLSearchParams({
        key: trelloKey || "",
        token: trelloToken || "",
        boardId: trelloBoardId || ""
      }).toString();

      const response = await fetch(`/api/trello/lists?${queryParams}`);
      const data = await response.json();
      if (response.ok && data.success) {
        setFetchedLists(data.lists);
        if (data.lists.length > 0) {
          setListsSuccessMessage(`¡Se encontraron ${data.lists.length} listas! Elige las correspondientes para cada estado haciendo clic.`);
        } else {
          setListsError("No se encontraron listas en este tablero. Asegúrate de tener al menos una lista.");
        }
      } else {
        setListsError(data.error || "Ocurrió un error al obtener las listas del tablero.");
      }
    } catch (err: any) {
      console.error("Error fetching lists:", err);
      setListsError("Error de conexión al obtener las listas.");
    } finally {
      setFetchingLists(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setMessage(null);

    let finalSlackUsername = "";
    if (leaderSlackUsername.trim()) {
      const sanitized = leaderSlackUsername.trim();
      const slackRegex = /^[a-zA-Z0-9._-]+$/;
      if (!slackRegex.test(sanitized)) {
        setMessage({
          type: "error",
          text: "El usuario de Slack solo puede contener letras, números, puntos, guiones y guiones bajos (sin espacios ni caracteres especiales)."
        });
        setSaving(false);
        return;
      }
      finalSlackUsername = "@" + sanitized;
    }

    const success = await onSave({
      gitProvider,
      githubToken,
      githubOwner,
      githubRepo,
      gitlabToken,
      gitlabOwner,
      gitlabRepo,
      trelloKey,
      trelloToken,
      trelloBoardId,
      trelloToDoListId,
      trelloInProgressListId,
      trelloDoneListId,
      leaderPassword,
      leaderName,
      leaderGithubUsername,
      leaderAvatarUrl,
      leaderEmail,
      leaderBio,
      leaderSlackUsername: finalSlackUsername,
      slackBotToken,
      slackWebhookUrl
    });

    setSaving(false);
    if (success) {
      setMessage({
        type: "success",
        text: "¡Configuración guardada y sincronizada correctamente en el servidor!"
      });
      setTimeout(() => setMessage(null), 4000);
    } else {
      setMessage({
        type: "error",
        text: "Error al guardar la configuración en el servidor."
      });
    }
  };

  return (
    <div className="bg-gray-900 border border-gray-800 rounded-2xl p-6 shadow-xl max-w-4xl mx-auto font-sans">
      <div className="flex items-center gap-3 border-b border-gray-800 pb-4 mb-6">
        <div className="p-2 bg-indigo-600/20 text-indigo-400 rounded-lg">
          <Settings className="w-5 h-5" />
        </div>
        <div>
          <h2 className="text-lg font-semibold text-white">Ajustes de Integración</h2>
          <p className="text-xs text-gray-400">Conecta tus APIs reales o utiliza el entorno seguro de pruebas.</p>
        </div>
      </div>

      <form onSubmit={handleSubmit} className="space-y-6">
        {/* Real Mode Indicator */}
        <div className="bg-gray-950/60 p-4 rounded-xl border border-gray-800 flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
          <div className="space-y-1 max-w-xl">
            <div className="flex items-center gap-2">
              <span className="font-semibold text-sm text-white flex items-center gap-1.5">
                <Server className="w-4 h-4 text-indigo-400" /> Modo Operativo Real (Producción)
              </span>
              <span className="text-[10px] px-2 py-0.5 rounded font-mono font-medium bg-indigo-950 text-indigo-400 border border-indigo-900/50">
                ACTIVO
              </span>
            </div>
            <p className="text-xs text-gray-400 leading-relaxed">
              El sistema se encuentra en producción operativa real. Todas las acciones se sincronizan directamente con tu Base de Datos MySQL de XAMPP, repositorios reales de GitHub y tableros de Trello.
            </p>
          </div>
        </div>

        {/* Plataforma Git Activa */}
        <div className="bg-gray-950/40 p-4 rounded-xl border border-gray-800 space-y-3">
          <label className="block text-xs font-bold text-gray-400 uppercase tracking-wider">Plataforma Git del Proyecto</label>
          <div className="flex gap-4">
            <button
              type="button"
              onClick={() => setGitProvider("github")}
              className={`flex-1 py-3 rounded-xl text-xs font-bold flex items-center justify-center gap-2 border transition cursor-pointer ${
                gitProvider === "github"
                  ? "bg-indigo-650/10 border-indigo-500 text-white shadow-md shadow-indigo-500/10"
                  : "bg-gray-950/20 border-gray-850 text-gray-450 hover:text-gray-200 hover:bg-gray-950/60"
              }`}
            >
              <Github className="w-4 h-4" />
              GitHub
            </button>
            <button
              type="button"
              onClick={() => setGitProvider("gitlab")}
              className={`flex-1 py-3 rounded-xl text-xs font-bold flex items-center justify-center gap-2 border transition cursor-pointer ${
                gitProvider === "gitlab"
                  ? "bg-indigo-650/10 border-indigo-500 text-white shadow-md shadow-indigo-500/10"
                  : "bg-gray-950/20 border-gray-850 text-gray-450 hover:text-gray-200 hover:bg-gray-950/60"
              }`}
            >
              <Gitlab className="w-4 h-4 text-orange-400" />
              GitLab
            </button>
          </div>
          <p className="text-[11px] text-gray-500 leading-normal">
            Esta plataforma se utilizará para detectar proyectos, realizar la vinculación de tareas e invitar colaboradores desde el panel de líder.
          </p>
        </div>

        {/* GitHub Integration Card */}
        {gitProvider === "github" && (
          <div>
            <div className="bg-gray-950/30 p-5 rounded-xl border border-gray-800 space-y-4">
              <h3 className="text-sm font-semibold text-white flex items-center gap-2 border-b border-gray-800/60 pb-2">
                <Github className="w-4 h-4 text-gray-300" /> Integración con GitHub (Repositorio de Referencia)
              </h3>
              
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-gray-400 mb-1">Dueño de la cuenta / Organización (Owner)</label>
                  <input
                    type="text"
                    value={githubOwner}
                    onChange={(e) => setGithubOwner(e.target.value)}
                    placeholder="Ej: tu-usuario-github"
                    className="w-full bg-gray-900 border border-gray-800 focus:border-indigo-500 rounded px-3 py-1.5 text-xs text-white placeholder-gray-600 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-gray-400 mb-1">Nombre del Repositorio Principal (Main Repo)</label>
                  <input
                    type="text"
                    value={githubRepo}
                    onChange={(e) => setGithubRepo(e.target.value)}
                    placeholder="Ej: sistema-produccion"
                    className="w-full bg-gray-900 border border-gray-800 focus:border-indigo-500 rounded px-3 py-1.5 text-xs text-white placeholder-gray-600 focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-gray-400 mb-1">
                  GitHub Personal Access Token (PAT) 
                  <span className="text-[10px] text-gray-500 font-normal ml-1">(Requiere permisos de escritura de ramas/código: 'repo' o 'contents:write')</span>
                </label>
                <input
                  type="password"
                  value={githubToken}
                  onChange={(e) => setGithubToken(e.target.value)}
                  placeholder={config.githubToken ? "••••••••••••••••••••••••••••••••••••" : "ghp_tuTokenDeGitHub"}
                  className="w-full bg-gray-900 border border-gray-800 focus:border-indigo-500 rounded px-3 py-1.5 text-xs text-white placeholder-gray-600 focus:outline-none font-mono"
                />
                <p className="text-[10px] text-gray-500 mt-1 flex items-center gap-1">
                  <Info className="w-3 h-3 flex-shrink-0" />
                  El token se guarda de manera segura en el servidor Express y nunca se expone directamente al navegador.
                </p>
              </div>
            </div>
          </div>
        )}

        {/* GitLab Integration Card */}
        {gitProvider === "gitlab" && (
          <div>
            <div className="bg-gray-950/30 p-5 rounded-xl border border-gray-800 space-y-4">
              <h3 className="text-sm font-semibold text-white flex items-center gap-2 border-b border-gray-800/60 pb-2">
                <Gitlab className="w-4 h-4 text-orange-400" /> Integración con GitLab (Proyecto de Referencia)
              </h3>
              
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-gray-400 mb-1">Dueño de la cuenta / Grupo (Owner/Namespace)</label>
                  <input
                    type="text"
                    value={gitlabOwner}
                    onChange={(e) => setGitlabOwner(e.target.value)}
                    placeholder="Ej: tu-usuario-grupo-gitlab"
                    className="w-full bg-gray-900 border border-gray-800 focus:border-indigo-500 rounded px-3 py-1.5 text-xs text-white placeholder-gray-600 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-gray-400 mb-1">Nombre / Ruta del Proyecto Principal (Main Project)</label>
                  <input
                    type="text"
                    value={gitlabRepo}
                    onChange={(e) => setGitlabRepo(e.target.value)}
                    placeholder="Ej: sistema-produccion"
                    className="w-full bg-gray-900 border border-gray-800 focus:border-indigo-500 rounded px-3 py-1.5 text-xs text-white placeholder-gray-600 focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-gray-400 mb-1">
                  GitLab Personal Access Token (PAT) 
                  <span className="text-[10px] text-gray-500 font-normal ml-1">(Opcional para públicos, requerido para privados: scope 'api' o 'read_api')</span>
                </label>
                <input
                  type="password"
                  value={gitlabToken}
                  onChange={(e) => setGitlabToken(e.target.value)}
                  placeholder={config.gitlabToken ? "••••••••••••••••••••••••••••••••••••" : "glpat-tuTokenDeGitLab"}
                  className="w-full bg-gray-900 border border-gray-800 focus:border-indigo-500 rounded px-3 py-1.5 text-xs text-white placeholder-gray-600 focus:outline-none font-mono"
                />
                <p className="text-[10px] text-gray-500 mt-1 flex items-center gap-1">
                  <Info className="w-3 h-3 flex-shrink-0" />
                  El token se guarda de manera segura en el servidor Express y nunca se expone directamente al navegador.
                </p>
              </div>
            </div>
          </div>
        )}

        {/* Trello Integration Card */}
        <div>
          <div className="bg-gray-950/30 p-5 rounded-xl border border-gray-800 space-y-4">
            <h3 className="text-sm font-semibold text-white flex items-center gap-2 border-b border-gray-800/60 pb-2">
              <Trello className="w-4 h-4 text-sky-400" /> Integración con Trello (Tablero Kanban)
            </h3>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-gray-400 mb-1">Trello Developer API Key</label>
                <input
                  type="text"
                  value={trelloKey}
                  onChange={(e) => setTrelloKey(e.target.value)}
                  placeholder="API Key de desarrollador de Trello"
                  className="w-full bg-gray-900 border border-gray-800 focus:border-indigo-500 rounded px-3 py-1.5 text-xs text-white placeholder-gray-600 focus:outline-none font-mono"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-gray-400 mb-1">Trello Token de Acceso</label>
                <input
                  type="password"
                  value={trelloToken}
                  onChange={(e) => setTrelloToken(e.target.value)}
                  placeholder="Token de miembro de Trello"
                  className="w-full bg-gray-900 border border-gray-800 focus:border-indigo-500 rounded px-3 py-1.5 text-xs text-white placeholder-gray-600 focus:outline-none font-mono"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-end">
              <div className="md:col-span-8">
                <label className="block text-xs font-medium text-gray-400 mb-1">Trello Board ID (ID del Tablero)</label>
                <input
                  type="text"
                  value={trelloBoardId}
                  onChange={(e) => setTrelloBoardId(e.target.value)}
                  placeholder="ID del tablero de Trello"
                  className="w-full bg-gray-900 border border-gray-800 focus:border-indigo-500 rounded px-3 py-1.5 text-xs text-white placeholder-gray-600 focus:outline-none font-mono"
                />
              </div>
              <div className="md:col-span-4">
                <button
                  type="button"
                  onClick={handleFetchTrelloLists}
                  disabled={fetchingLists}
                  className="w-full bg-indigo-600/20 hover:bg-indigo-600/35 border border-indigo-500/30 text-indigo-400 hover:text-indigo-300 disabled:bg-gray-800 disabled:text-gray-500 text-xs font-semibold py-1.5 px-3 rounded flex items-center justify-center gap-1.5 transition duration-150 cursor-pointer"
                >
                  {fetchingLists ? (
                    <>
                      <RefreshCw className="w-3.5 h-3.5 animate-spin" /> Consultando...
                    </>
                  ) : (
                    <>
                      <List className="w-3.5 h-3.5" /> Consultar Listas
                    </>
                  )}
                </button>
              </div>
            </div>

            {/* List Helper Widget */}
            {(listsError || listsSuccessMessage || fetchedLists.length > 0) && (
              <div className="bg-gray-950/80 border border-gray-800 p-4 rounded-xl space-y-3">
                {listsSuccessMessage && (
                  <div className="text-[11px] text-emerald-400 flex items-center gap-1.5 font-medium">
                    <CheckCircle2 className="w-4 h-4 text-emerald-400" /> {listsSuccessMessage}
                  </div>
                )}
                {listsError && (
                  <div className="text-[11px] text-red-400 flex items-center gap-1.5 font-medium">
                    <AlertTriangle className="w-4 h-4 text-red-400" /> {listsError}
                  </div>
                )}

                {fetchedLists.length > 0 && (
                  <div className="space-y-2">
                    <span className="text-[10px] font-bold text-gray-500 uppercase tracking-wider block">Listas encontradas en tu Tablero</span>
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 max-h-[220px] overflow-y-auto pr-1">
                      {fetchedLists.map((list) => {
                        const isToDo = trelloToDoListId === list.id;
                        const isInProgress = trelloInProgressListId === list.id;
                        const isDone = trelloDoneListId === list.id;

                        return (
                          <div
                            key={list.id}
                            className={`p-2.5 rounded-lg border text-xs flex flex-col justify-between gap-2 transition duration-150 ${
                              isToDo ? "bg-indigo-950/20 border-indigo-500/50" :
                              isInProgress ? "bg-amber-950/20 border-amber-500/50" :
                              isDone ? "bg-emerald-950/20 border-emerald-500/50" :
                              "bg-gray-900/40 border-gray-850 hover:border-gray-700"
                            }`}
                          >
                            <div className="flex flex-col">
                              <span className="font-semibold text-white break-all">{list.name}</span>
                              <span className="text-[9px] text-gray-500 font-mono select-all mt-0.5">{list.id}</span>
                            </div>

                            <div className="flex items-center gap-1 mt-1 pt-1.5 border-t border-gray-850">
                              <button
                                type="button"
                                onClick={() => setTrelloToDoListId(list.id)}
                                className={`text-[8px] font-bold px-1.5 py-0.5 rounded transition ${
                                  isToDo 
                                    ? "bg-indigo-600 text-white" 
                                    : "bg-gray-800 text-gray-400 hover:text-white"
                                }`}
                              >
                                Por Hacer
                              </button>
                              <button
                                type="button"
                                onClick={() => setTrelloInProgressListId(list.id)}
                                className={`text-[8px] font-bold px-1.5 py-0.5 rounded transition ${
                                  isInProgress 
                                    ? "bg-amber-600 text-white" 
                                    : "bg-gray-800 text-gray-400 hover:text-white"
                                }`}
                              >
                                En Progreso
                              </button>
                              <button
                                type="button"
                                onClick={() => setTrelloDoneListId(list.id)}
                                className={`text-[8px] font-bold px-1.5 py-0.5 rounded transition ${
                                  isDone 
                                    ? "bg-emerald-600 text-white" 
                                    : "bg-gray-800 text-gray-400 hover:text-white"
                                }`}
                              >
                                Completado
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* List Configuration Fields */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-medium text-gray-400 mb-1 flex items-center gap-1.5">
                  <span className="w-1.5 h-1.5 rounded-full bg-indigo-500"></span> ID Lista: Por Hacer
                </label>
                <input
                  type="text"
                  value={trelloToDoListId}
                  onChange={(e) => setTrelloToDoListId(e.target.value)}
                  placeholder="ID de la lista Por Hacer"
                  className="w-full bg-gray-900 border border-gray-800 focus:border-indigo-500 rounded px-3 py-1.5 text-xs text-white placeholder-gray-600 focus:outline-none font-mono"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-gray-400 mb-1 flex items-center gap-1.5">
                  <span className="w-1.5 h-1.5 rounded-full bg-amber-500"></span> ID Lista: En Progreso
                </label>
                <input
                  type="text"
                  value={trelloInProgressListId}
                  onChange={(e) => setTrelloInProgressListId(e.target.value)}
                  placeholder="ID de la lista En Progreso"
                  className="w-full bg-gray-900 border border-gray-800 focus:border-indigo-500 rounded px-3 py-1.5 text-xs text-white placeholder-gray-600 focus:outline-none font-mono"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-gray-400 mb-1 flex items-center gap-1.5">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500"></span> ID Lista: Completado (Done)
                </label>
                <input
                  type="text"
                  value={trelloDoneListId}
                  onChange={(e) => setTrelloDoneListId(e.target.value)}
                  placeholder="ID de la lista Completado"
                  className="w-full bg-gray-900 border border-gray-800 focus:border-indigo-500 rounded px-3 py-1.5 text-xs text-white placeholder-gray-600 focus:outline-none font-mono"
                />
              </div>
            </div>
            
            <div className="p-3 bg-indigo-950/20 rounded-lg border border-indigo-900/40 text-xs text-indigo-300 leading-relaxed flex gap-2.5">
              <HelpCircle className="w-5 h-5 flex-shrink-0 text-indigo-400" />
              <div>
                <span className="font-semibold block mb-0.5">¿Cómo obtener tus credenciales de Trello?</span>
                Para usar las APIs reales, obtén tu Key y Token ingresando a <a href="https://trello.com/power-ups/admin" target="_blank" rel="noopener noreferrer" className="underline text-indigo-400 hover:text-indigo-300">Trello Power-Up Admin</a>. El ID del tablero y las listas los puedes extraer directamente de la URL del tablero o mediante herramientas del navegador.
              </div>
            </div>
          </div>
        </div>

        {/* Project Leader Profile & Security Configuration */}
        <div className="bg-gray-950/30 p-5 rounded-xl border border-gray-800 space-y-4">
          <h3 className="text-sm font-semibold text-white flex items-center gap-2 border-b border-gray-800/60 pb-2">
            <Info className="w-4 h-4 text-indigo-400" /> Perfil y Seguridad - Líder de Proyecto
          </h3>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="space-y-3">
              <div>
                <label className="block text-xs font-medium text-gray-400 mb-1">Nombre Completo del Líder</label>
                <input
                  type="text"
                  value={leaderName}
                  onChange={(e) => setLeaderName(e.target.value)}
                  placeholder="Ej: Alejandro Pérez"
                  className="w-full bg-gray-900 border border-gray-800 focus:border-indigo-500 rounded px-3 py-1.5 text-xs text-white placeholder-gray-650 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-gray-400 mb-1">Usuario de GitHub</label>
                <input
                  type="text"
                  value={leaderGithubUsername}
                  onChange={(e) => setLeaderGithubUsername(e.target.value)}
                  placeholder="Ej: leader-dev"
                  className="w-full bg-gray-900 border border-gray-800 focus:border-indigo-500 rounded px-3 py-1.5 text-xs text-white placeholder-gray-650 focus:outline-none font-mono"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-gray-400 mb-1">Email del Líder</label>
                <input
                  type="email"
                  value={leaderEmail}
                  onChange={(e) => setLeaderEmail(e.target.value)}
                  placeholder="Ej: lider@empresa.com"
                  className="w-full bg-gray-900 border border-gray-800 focus:border-indigo-500 rounded px-3 py-1.5 text-xs text-white placeholder-gray-650 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-gray-400 mb-1">Biografía</label>
                <textarea
                  value={leaderBio}
                  onChange={(e) => setLeaderBio(e.target.value)}
                  placeholder="Una breve descripción..."
                  className="w-full bg-gray-900 border border-gray-800 focus:border-indigo-500 rounded px-3 py-1.5 text-xs text-white placeholder-gray-650 focus:outline-none"
                  rows={3}
                />
              </div>
            </div>

            <div className="space-y-3">
              <div>
                <label className="block text-xs font-medium text-gray-400 mb-1">URL de Avatar</label>
                <input
                  type="text"
                  value={leaderAvatarUrl}
                  onChange={(e) => setLeaderAvatarUrl(e.target.value)}
                  placeholder="https://images.unsplash.com/..."
                  className="w-full bg-gray-900 border border-gray-800 focus:border-indigo-500 rounded px-3 py-1.5 text-xs text-white placeholder-gray-650 focus:outline-none text-ellipsis"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-gray-400 mb-1">Contraseña de Acceso del Líder</label>
                <input
                  type="password"
                  value={leaderPassword}
                  onChange={(e) => setLeaderPassword(e.target.value)}
                  placeholder="Ej: admin"
                  className="w-full bg-gray-900 border border-gray-800 focus:border-indigo-500 rounded px-3 py-1.5 text-xs text-white placeholder-gray-650 focus:outline-none font-mono"
                />
              </div>

              <div className="pt-2">
                <p className="text-[10px] text-gray-500 leading-relaxed">
                  Esta información define la identidad del Líder en la interfaz y la contraseña necesaria para iniciar sesión y configurar la plataforma.
                </p>
              </div>
            </div>
          </div>
        </div>

        {/* Slack Integration Section */}
        <div className="bg-gray-950/30 p-5 rounded-xl border border-gray-800 space-y-4">
          <div className="flex items-center justify-between border-b border-gray-800/60 pb-2">
            <h3 className="text-sm font-semibold text-white flex items-center gap-2">
              <Slack className="w-4 h-4 text-[#4A154B]" /> Integración y Vinculación con Slack
            </h3>
            <span className={`text-[10px] px-2 py-0.5 rounded font-mono font-bold flex items-center gap-1 ${
              leaderSlackUsername.trim()
                ? "bg-emerald-950 text-emerald-400 border border-emerald-900/50"
                : "bg-red-950 text-red-400 border border-red-900/50"
            }`}>
              <span className={`w-1.5 h-1.5 rounded-full ${leaderSlackUsername.trim() ? "bg-emerald-400 animate-pulse" : "bg-red-400"}`}></span>
              {leaderSlackUsername.trim() ? "CONECTADO" : "SIN VINCULAR"}
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6 items-start">
            <div className="md:col-span-2 space-y-2">
              <p className="text-xs text-gray-300 font-medium">Vincula tu cuenta de Slack para habilitar la comunicación real y bidireccional</p>
              <p className="text-[11px] text-gray-400 leading-relaxed">
                Ingresa tu nombre de usuario de Slack para el chat local. Opcionalmente, configura un <strong>Bot Token de Slack (xoxb-...)</strong> o una <strong>Webhook URL</strong> para que todos los mensajes, alertas de commits y notificaciones se sincronicen en tiempo real con canales reales de tu espacio de trabajo de Slack (como <code>#general</code>, <code>#desarrollo</code> y <code>#alertas-bot</code>).
              </p>
              <p className="text-[10px] text-gray-500 italic leading-relaxed">
                Nota: Si configuras el Bot Token, la aplicación consultará el historial de tus canales reales de Slack de forma bidireccional de manera automática.
              </p>
            </div>

            <div className="space-y-3 bg-gray-950/60 p-4 rounded-xl border border-gray-850">
              <div>
                <label className="block text-[11px] font-semibold text-gray-300 mb-1 flex items-center gap-1">
                  Usuario de Slack <span className="text-indigo-400">*</span>
                </label>
                <div className="relative">
                  <span className="absolute left-2.5 top-1/2 -translate-y-1/2 text-xs font-semibold text-gray-500 font-mono">@</span>
                  <input
                    type="text"
                    value={leaderSlackUsername}
                    onChange={(e) => {
                      let val = e.target.value;
                      if (val.startsWith("@")) {
                        val = val.substring(1);
                      }
                      setLeaderSlackUsername(val);
                    }}
                    placeholder="nombre_usuario"
                    className="w-full bg-gray-900 border border-gray-800 focus:border-indigo-500 rounded px-3 py-1.5 pl-6 text-xs text-white placeholder-gray-650 focus:outline-none font-mono"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-gray-300 mb-1 flex items-center gap-1">
                  Slack Bot Token <span className="text-gray-500">(Opcional)</span>
                </label>
                <input
                  type="password"
                  value={slackBotToken}
                  onChange={(e) => setSlackBotToken(e.target.value)}
                  placeholder={slackBotToken ? "••••••••••••••••••••••••" : "xoxb-tuTokenDeBot"}
                  className="w-full bg-gray-900 border border-gray-800 focus:border-indigo-500 rounded px-3 py-1.5 text-xs text-white placeholder-gray-650 focus:outline-none font-mono"
                />
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-gray-300 mb-1 flex items-center gap-1">
                  Slack Webhook URL <span className="text-gray-500">(Opcional)</span>
                </label>
                <input
                  type="text"
                  value={slackWebhookUrl}
                  onChange={(e) => setSlackWebhookUrl(e.target.value)}
                  placeholder="https://hooks.slack.com/services/..."
                  className="w-full bg-gray-900 border border-gray-800 focus:border-indigo-500 rounded px-3 py-1.5 text-xs text-white placeholder-gray-650 focus:outline-none font-mono"
                />
              </div>
            </div>
          </div>
        </div>

        {/* Error/Success alerts */}
        {message && (
          <div className={`p-4 rounded-xl flex items-center gap-3 border text-xs leading-relaxed ${
            message.type === "success" 
              ? "bg-emerald-950/40 text-emerald-400 border-emerald-900/60" 
              : "bg-red-950/40 text-red-400 border-red-900/60"
          }`}>
            {message.type === "success" ? (
              <CheckCircle2 className="w-5 h-5 text-emerald-400 flex-shrink-0" />
            ) : (
              <AlertTriangle className="w-5 h-5 text-red-400 flex-shrink-0" />
            )}
            <div>{message.text}</div>
          </div>
        )}

        {/* Actions bar */}
        <div className="flex items-center justify-end border-t border-gray-800 pt-5">
          <button
            type="submit"
            disabled={saving}
            className="bg-indigo-600 hover:bg-indigo-500 text-white disabled:bg-gray-800 disabled:text-gray-500 text-xs font-semibold py-2 px-5 rounded-lg flex items-center gap-2 transition cursor-pointer shadow-lg shadow-indigo-600/15"
          >
            {saving ? (
              "Guardando..."
            ) : (
              <>
                <Save className="w-4 h-4" /> Guardar Configuración
              </>
            )}
          </button>
        </div>
      </form>
    </div>
  );
}
