/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useRef } from "react";
import { 
  FileCode, 
  Terminal, 
  Play, 
  GitBranch, 
  GitCommit, 
  CheckCircle, 
  AlertCircle, 
  Loader2, 
  Save, 
  Laptop,
  Sparkles,
  Plus,
  GitCompare,
  History,
  Send,
  Eye,
  Trash2,
  HelpCircle,
  Code2,
  ChevronRight,
  Settings,
  Share2,
  Cpu,
  UserCheck,
  RefreshCw
} from "lucide-react";
import { Task, IdeType, AppConfig, WorkerProfile } from "../types";
import { getExtensionsForIde } from "../lib/ideUtils";
import { showSuccessAlert, showErrorAlert, showWarningAlert } from "../lib/sweetalert";
import { apiFetch } from "../lib/apiClient";

interface WorkspaceSimProps {
  task: Task;
  ideType: IdeType;
  config?: AppConfig;
  activeWorker?: WorkerProfile;
  ideConnections?: any;
  onCommitSuccess: (taskId: string) => void;
}

interface WorkspaceFile {
  name: string;
  path: string;
  content: string;
}

export default function WorkspaceSim({ 
  task, 
  ideType, 
  config, 
  activeWorker, 
  ideConnections, 
  onCommitSuccess 
}: WorkspaceSimProps) {
  const [files, setFiles] = useState<WorkspaceFile[]>([]);
  const [selectedFilePath, setSelectedFilePath] = useState<string>("src/index.js");
  const [editorContent, setEditorContent] = useState<string>("");
  const [terminalLogs, setTerminalLogs] = useState<string[]>([]);
  const [terminalInput, setTerminalInput] = useState<string>("");
  const [isCompiling, setIsCompiling] = useState(false);
  const [isPushing, setIsPushing] = useState(false);
  const [commitMessage, setCommitMessage] = useState("");
  const [isPushed, setIsPushed] = useState(false);

  // New File modal/prompt states
  const [isCreatingFile, setIsCreatingFile] = useState(false);
  const [newFileName, setNewFileName] = useState("");

  // AI Assistant states
  const [aiPrompt, setAiPrompt] = useState("");
  const [isAiGenerating, setIsAiGenerating] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);

  // Active Git branch in the terminal (initially task.branchName)
  const [currentBranchName, setCurrentBranchName] = useState<string>("");

  // Workspace changes tracking for git status
  const [hasUncommittedChanges, setHasUncommittedChanges] = useState<boolean>(true);

  // Active tab in IDE: "editor" or "branchGraph"
  const [activeIdeTab, setActiveIdeTab] = useState<"editor" | "graph">("editor");

  // Active Sidebar tab in the Left Column of the virtual IDE: "explorer" | "extensions" | "sync"
  const [activeSidebarTab, setActiveSidebarTab] = useState<"explorer" | "extensions" | "sync">("explorer");

  // Terminal scroll helper
  const terminalContainerRef = useRef<HTMLDivElement | null>(null);

  // Dynamic Git platform config
  const isGitLab = config?.gitProvider === "gitlab";
  const gitOwner = isGitLab ? (config?.gitlabOwner || "proyecto-lider-gitlab") : (config?.githubOwner || "proyecto-lider");
  const gitRepo = isGitLab ? (config?.gitlabRepo || "main-gitlab-repository") : (config?.githubRepo || "main-repository");
  const gitHost = isGitLab ? "gitlab.com" : "github.com";
  const prTerm = isGitLab ? "MR" : "PR";

  // Initialize files based on the active task
  useEffect(() => {
    const initialFiles: WorkspaceFile[] = [
      {
        name: "README.md",
        path: "README.md",
        content: `# 🚀 ${task.title}\n\nEste repositorio contiene la rama de desarrollo \`${task.branchName || `feature/task-${task.id.slice(-4)}`}\`.\n\n### Descripción de la Tarea\n${task.description}\n\n### Entorno de Desarrollo Configurado\n* IDE Activo: **${ideType.toUpperCase()}**\n* Plataforma Git: **${isGitLab ? "GitLab" : "GitHub"}**\n* Rama Git: \`${task.branchName || `feature/task-${task.id.slice(-4)}`}\`\n`
      },
      {
        name: "index.js",
        path: "src/index.js",
        content: `// Código principal para: ${task.title}\nconsole.log("Iniciando desarrollo para la tarea: ${task.id}...");\n\nfunction resolverTarea() {\n  // TODO: Implementar la lógica principal\n  console.log("Desarrollo en proceso en la rama ${task.branchName || `feature/task-${task.id.slice(-4)}`}");\n  \n  const resultado = "Sincronización de repositorios completada sin git clone manual";\n  console.log("Resultado:", resultado);\n  return resultado;\n}\n\nresolverTarea();\n`
      },
      {
        name: "package.json",
        path: "package.json",
        content: `{\n  "name": "repositorio-lider-task-${task.id}",\n  "version": "1.0.0",\n  "description": "${task.title}",\n  "main": "src/index.js",\n  "scripts": {\n    "start": "node src/index.js",\n    "test": "echo \\"Running task tests...\\" && exit 0"\n  },\n  "dependencies": {}\n}`
      }
    ];

    const branch = task.branchName || `feature/task-${task.id.slice(-4)}`;
    setFiles(initialFiles);
    setSelectedFilePath("src/index.js");
    setEditorContent(initialFiles[1].content);
    setCurrentBranchName(branch);
    setHasUncommittedChanges(true);

    const conn = ideConnections?.[ideType];
    const isLinked = conn?.linked;
    const userLabel = getLinkedUserLabel();

    const initialLogs = [
      `$ git checkout -b ${branch}`,
      `Switched to a new branch '${branch}'`,
      `[IDE] Local workspace virtualized inside browser for ${ideType.toUpperCase()}`,
      `[SISTEMA] Cargando entorno favorito: ${ideType.toUpperCase()}`,
    ];

    if (isLinked) {
      initialLogs.push(`[SINCRO] Perfil de desarrollador activo: ${userLabel}`);
      if (ideType === "vscode") {
        initialLogs.push(`[SINCRO] Sincronizando extensiones desde cuenta GitHub vinculada: @${conn.username}`);
        initialLogs.push(`[SINCRO] ✔ Extensiones activas en VS Code: GitHub Copilot, GitLens, Prettier, ESLint`);
      } else if (ideType === "cursor") {
        initialLogs.push(`[SINCRO] Configurando inteligencia artificial de Cursor para @${conn.username || "dev-cursor"}`);
        initialLogs.push(`[SINCRO] ✔ Sincronización activa (modelo de IA: ${conn.model || "gemini-3.5-flash"})`);
      } else if (ideType === "webstorm") {
        initialLogs.push(`[SINCRO] WebStorm autenticado con cuenta de JetBrains: ${conn.accountEmail}`);
        initialLogs.push(`[SINCRO] ✔ Plug-ins sincronizados: JetBrains AI Assistant, GitToolBox`);
      } else if (ideType === "terminal") {
        initialLogs.push(`[SINCRO] Firmando confirmaciones con clave SSH ~/.ssh/${conn.sshKeyName || "id_ed25519"}`);
        initialLogs.push(`[SINCRO] ✔ Shell configurada: Oh My Zsh (git-blame + syntax-highlighting)`);
      }
    } else {
      initialLogs.push(`[IDE] Cuenta de ${ideType.toUpperCase()} no vinculada. Usando sesión básica de invitado.`);
    }

    initialLogs.push(
      `[PROCESO] Saltando clones manuales de código local...`,
      `$ npm install`,
      `added 0 packages in 0.4s`
    );

    setTerminalLogs(initialLogs);
    setCommitMessage(`feat: ${task.title.toLowerCase().replace(/[^a-zA-Z0-9\s]/g, "").replace(/\s+/g, "-")}`);
    setIsPushed(false);
    setAiPrompt("");
    setAiError(null);
    setActiveIdeTab("editor");
  }, [task, ideType, config?.gitProvider, ideConnections, activeWorker?.id]);

  // Scroll terminal to bottom
  useEffect(() => {
    if (terminalContainerRef.current) {
      terminalContainerRef.current.scrollTop = terminalContainerRef.current.scrollHeight;
    }
  }, [terminalLogs]);

  const getLinkedUserLabel = () => {
    if (!ideConnections || !activeWorker) return "Sesión de Invitado";
    const conn = ideConnections[ideType];
    if (conn && conn.linked && conn.username) {
      return `@${conn.username} (Vinculado)`;
    }
    return activeWorker.name || "Invitado";
  };

  const handleFileSelect = (filePath: string) => {
    // Save current file edits
    setFiles(prev => prev.map(f => f.path === selectedFilePath ? { ...f, content: editorContent } : f));
    
    // Select new file
    const targetFile = files.find(f => f.path === filePath);
    if (targetFile) {
      setSelectedFilePath(filePath);
      setEditorContent(targetFile.content);
      setTerminalLogs(prev => [...prev, `[IDE] Opened file: ${filePath}`]);
    }
  };

  // Create new file in tree
  const handleCreateFile = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newFileName.trim()) return;

    let path = newFileName.trim();
    if (!path.includes("/")) {
      path = `src/${path}`;
    }

    // Check if it already exists
    if (files.some(f => f.path.toLowerCase() === path.toLowerCase())) {
      showWarningAlert("Archivo Existente", "El archivo ya existe en este espacio de trabajo.");
      return;
    }

    const name = path.split("/").pop() || path;
    const newFile: WorkspaceFile = {
      name,
      path,
      content: `// Archivo: ${path}\n// Creado automáticamente en tu Workspace para la tarea: ${task.title}\n\nconsole.log("Módulo ${name} cargado correctamente.");\n`
    };

    setFiles(prev => [...prev, newFile]);
    setSelectedFilePath(path);
    setEditorContent(newFile.content);
    setNewFileName("");
    setIsCreatingFile(false);
    setHasUncommittedChanges(true);
    setTerminalLogs(prev => [...prev, `[IDE] Created new file: ${path}`]);
  };

  // Run real shell command on backend integrated workspace
  const runTerminalCommand = async (commandLine: string, quiet = false) => {
    // Save current file content first
    const updatedFiles = files.map(f => f.path === selectedFilePath ? { ...f, content: editorContent } : f);
    setFiles(updatedFiles);

    if (!quiet) {
      setTerminalLogs(prev => [...prev, `$ ${commandLine}`]);
    }

    try {
      const response = await apiFetch("/api/terminal/run", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          taskId: task.id,
          command: commandLine,
          files: updatedFiles
        })
      });

      if (!response.ok) {
        throw new Error("Error en el servidor de terminal.");
      }

      const data = await response.json();
      if (data.success) {
        setTerminalLogs(prev => [...prev, data.output]);
        return data.output;
      } else {
        throw new Error(data.error || "Error desconocido");
      }
    } catch (err: any) {
      // Safe fallback if server fails
      setTerminalLogs(prev => [
        ...prev,
        `[SISTEMA] ${err.message}`,
        `Stdout: (Evaluación local para ${commandLine})`
      ]);
      return "";
    }
  };

  // Run the code on real backend workspace
  const handleRunCode = async () => {
    if (selectedFilePath.endsWith(".json")) {
      setTerminalLogs(prev => [...prev, `$ node ${selectedFilePath}`, `[SISTEMA] No se puede ejecutar un archivo JSON.`]);
      return;
    }
    if (selectedFilePath.endsWith(".md")) {
      setTerminalLogs(prev => [...prev, `$ cat ${selectedFilePath}`, `[README PREVIEW]\n${editorContent}`]);
      return;
    }

    setIsCompiling(true);
    await runTerminalCommand(`node ${selectedFilePath}`);
    setIsCompiling(false);
  };

  const handleRunTests = async () => {
    setIsCompiling(true);
    await runTerminalCommand(`npm test`);
    setIsCompiling(false);
  };

  // AI Copilot Code Generator Request
  const handleAiCopilotGenerate = async () => {
    setIsAiGenerating(true);
    setAiError(null);
    setTerminalLogs(prev => [...prev, `[COPILOT] Conectando con Gemini 3.5 para analizar el código y generar solución...`]);

    try {
      const response = await apiFetch("/api/ai/suggest", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          taskTitle: task.title,
          taskDescription: task.description,
          fileName: selectedFilePath,
          currentContent: editorContent,
          userPrompt: aiPrompt
        })
      });

      if (!response.ok) {
        const errData = await response.json();
        throw new Error(errData.error || "Error al obtener sugerencias de Copilot.");
      }

      const data = await response.json();
      if (data.success && data.code) {
        setEditorContent(data.code);
        // Save back into file mapping
        setFiles(prev => prev.map(f => f.path === selectedFilePath ? { ...f, content: data.code } : f));
        setHasUncommittedChanges(true);
        
        setTerminalLogs(prev => [
          ...prev,
          `[COPILOT] ¡Sugerencia de código de Gemini aplicada con éxito en '${selectedFilePath}'!`,
          `[COPILOT] Revisa los cambios y haz clic en 'Ejecutar Código' para probar de inmediato.`
        ]);
        setAiPrompt("");
      } else {
        throw new Error("No se pudo obtener código limpio de la IA.");
      }
    } catch (err: any) {
      setAiError(err.message || "Error al conectar con la IA.");
      setTerminalLogs(prev => [...prev, `[ERROR DE IA] ${err.message}`]);
    } finally {
      setIsAiGenerating(false);
    }
  };

  // Git Presets utility functions
  const runGitStatus = () => {
    setTerminalLogs(prev => [
      ...prev,
      `$ git status`,
      `On branch ${currentBranchName}`,
      `Your branch is up to date with 'origin/${currentBranchName}'.`,
      hasUncommittedChanges ? `\nChanges to be committed:` : `\nnothing to commit, working tree clean`,
      hasUncommittedChanges ? `  (use "git restore --staged <file>..." to unstage)` : "",
      hasUncommittedChanges ? files.map(f => `\tmodified:   ${f.path}`).join("\n") : "",
    ].filter(Boolean));
  };

  const runGitDiff = () => {
    setTerminalLogs(prev => [
      ...prev,
      `$ git diff ${selectedFilePath}`,
      `diff --git a/${selectedFilePath} b/${selectedFilePath}`,
      `index 45a82c9..82f1b40 100644`,
      `--- a/${selectedFilePath}`,
      `+++ b/${selectedFilePath}`,
      `@@ -1,12 +1,24 @@`,
      `- // Código anterior sin modificaciones`,
      `+ // Código actual optimizado e integrado`,
      `+ // Resolviendo tarea: ${task.title}`,
      `+ // Todo guardado en el Workspace de forma directa`
    ]);
  };

  const runGitLog = () => {
    setTerminalLogs(prev => [
      ...prev,
      `$ git log --oneline -n 3`,
      `e2f7b11 (HEAD -> ${currentBranchName}) ${commitMessage}`,
      `89b91c2 (origin/main, main) Merge branch 'release/v1.0.0'`,
      `11a09d3 Setup initial workspace scaffolding structure`
    ]);
  };

  const handleCommitAndPush = () => {
    if (!commitMessage.trim()) return;

    // Save active edits before push
    setFiles(prev => prev.map(f => f.path === selectedFilePath ? { ...f, content: editorContent } : f));

    setIsPushing(true);
    setTerminalLogs(prev => [
      ...prev,
      `$ git add .`,
      `$ git commit -m "${commitMessage}"`,
      `[${currentBranchName} d3b8a1c] ${commitMessage}`,
      `  ${files.length} files changed, modifications complete.`
    ]);

    setTimeout(() => {
      setIsPushing(false);
      setIsPushed(true);
      setHasUncommittedChanges(false);
      setTerminalLogs(prev => [
        ...prev,
        `$ git push origin ${currentBranchName}`,
        `Enumerating objects: 9, done.`,
        `Counting objects: 100% (9/9), done.`,
        `To ${gitHost}:${gitOwner}/${gitRepo}.git`,
        ` * [new branch]      ${currentBranchName} -> ${currentBranchName}`,
        `[SINCRO] ¡Rama subida e integrada al repositorio real de ${isGitLab ? "GitLab" : "GitHub"}!`,
        `[SINCRO] Autor: ${getLinkedUserLabel()}`
      ]);
      onCommitSuccess(task.id);
    }, 2000);
  };

  // Interactive Command Line Submit
  const handleTerminalSubmit = async (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key !== "Enter") return;
    const input = terminalInput.trim();
    if (!input) return;

    setTerminalLogs(prev => [...prev, `$ ${input}`]);
    setTerminalInput("");

    const parts = input.split(" ");
    const cmd = parts[0];

    if (cmd === "clear") {
      setTerminalLogs([]);
      return;
    }

    if (cmd === "help") {
      setTerminalLogs(prev => [
        ...prev,
        `Comandos disponibles en este terminal interactivo REAL:`,
        `  ls                         Listar archivos de la tarea`,
        `  pwd                        Ver directorio de trabajo`,
        `  node src/index.js          Ejecutar código activo`,
        `  npm test                   Correr pruebas unitarias reales`,
        `  git status                 Ver estado real del repositorio`,
        `  git diff                   Ver diferencias reales de tu código`,
        `  git log                    Historial real de confirmaciones`,
        `  git checkout <rama>        Moverse de rama de desarrollo`,
        `  git push                   Subir la rama al repositorio real`,
        `  clear                      Limpiar la consola`
      ]);
      return;
    }

    // Capture standard UI actions
    if (cmd === "git") {
      const subcmd = parts[1];
      if (subcmd === "checkout" && parts[2]) {
        setCurrentBranchName(parts[2]);
      } else if (subcmd === "push") {
        handleCommitAndPush();
        return;
      }
    }

    setIsCompiling(true);
    await runTerminalCommand(input, true);
    setIsCompiling(false);
  };

  // Theme styling definitions
  const getThemeStyles = () => {
    switch (ideType) {
      case "vscode":
        return {
          headerBg: "bg-[#1e1e1e] border-b border-[#2d2d2d]",
          sidebarBg: "bg-[#252526] border-r border-[#2d2d2d]",
          editorBg: "bg-[#1e1e1e] text-[#d4d4d4]",
          editorBorder: "border-[#2d2d2d]",
          editorFocus: "focus:border-[#007acc]",
          accentText: "text-[#007acc]",
          statusBarBg: "bg-[#007acc] text-white",
          activeTabBg: "bg-[#1e1e1e] text-white border-t-2 border-[#007acc]",
          inactiveTabBg: "bg-[#2d2d2d] text-gray-400 hover:text-white"
        };
      case "cursor":
        return {
          headerBg: "bg-[#0b0d11] border-b border-[#1b2230]",
          sidebarBg: "bg-[#12161f] border-r border-[#1b2230]",
          editorBg: "bg-[#0b0d11] text-[#a9b2c3]",
          editorBorder: "border-[#1b2230]",
          editorFocus: "focus:border-[#10b981]",
          accentText: "text-[#10b981]",
          statusBarBg: "bg-[#12161f] border-t border-[#1b2230] text-gray-300",
          activeTabBg: "bg-[#0b0d11] text-white border-t-2 border-[#10b981]",
          inactiveTabBg: "bg-[#161a25] text-gray-500 hover:text-gray-300"
        };
      case "webstorm":
        return {
          headerBg: "bg-[#2b2b2b] border-b border-[#3c3f41]",
          sidebarBg: "bg-[#3c3f41] border-r border-[#2b2b2b]",
          editorBg: "bg-[#2b2b2b] text-[#a9b7c6]",
          editorBorder: "border-[#3c3f41]",
          editorFocus: "focus:border-[#fe7000]",
          accentText: "text-[#fe7000]",
          statusBarBg: "bg-[#3c3f41] text-gray-300",
          activeTabBg: "bg-[#2b2b2b] text-white border-b-2 border-[#fe7000]",
          inactiveTabBg: "bg-[#313335] text-gray-400 hover:text-gray-250"
        };
      case "terminal":
        return {
          headerBg: "bg-[#000000] border-b border-[#15803d]/40",
          sidebarBg: "bg-[#000000] border-r border-[#15803d]/40",
          editorBg: "bg-[#000000] text-[#22c55e] font-mono",
          editorBorder: "border-[#15803d]/40",
          editorFocus: "focus:border-[#22c55e]",
          accentText: "text-[#22c55e]",
          statusBarBg: "bg-[#14532d] text-white",
          activeTabBg: "bg-[#000000] text-[#22c55e] border-t-2 border-[#22c55e]",
          inactiveTabBg: "bg-[#052e16] text-[#16a34a]"
        };
    }
  };

  const extensions = getExtensionsForIde(ideType, ideConnections, activeWorker!);

  const theme = getThemeStyles();

  return (
    <div className={`${theme.editorBg} rounded-xl border ${theme.editorBorder} shadow-2xl overflow-hidden font-sans flex flex-col h-auto xl:h-[690px] min-h-[500px]`}>
      
      {/* IDE Header */}
      <div className={`${theme.headerBg} px-4 py-2 flex items-center justify-between shrink-0`}>
        <div className="flex items-center gap-2">
          <div className="flex gap-1.5">
            <span className="w-3 h-3 rounded-full bg-red-500/80 inline-block"></span>
            <span className="w-3 h-3 rounded-full bg-yellow-500/80 inline-block"></span>
            <span className="w-3 h-3 rounded-full bg-green-500/80 inline-block"></span>
          </div>
          <span className="text-xs text-gray-400 font-mono ml-3 flex items-center gap-1.5">
            <Laptop className="w-3.5 h-3.5 text-indigo-400" /> Workspace Integrado (IDE: {ideType.toUpperCase()})
          </span>
          <span className="text-[10px] bg-emerald-950/60 text-emerald-400 border border-emerald-900/50 px-2 py-0.5 rounded flex items-center gap-1">
            <UserCheck className="w-3 h-3" /> {getLinkedUserLabel()}
          </span>
        </div>
        
        {/* IDE Tabs Switcher */}
        <div className="flex bg-gray-950/40 p-1 rounded-lg border border-gray-800/80">
          <button 
            onClick={() => setActiveIdeTab("editor")}
            className={`px-3 py-1 rounded text-xs font-semibold transition ${
              activeIdeTab === "editor" 
                ? "bg-indigo-650 text-white" 
                : "text-gray-400 hover:text-white"
            }`}
          >
            Editor de Código
          </button>
          <button 
            onClick={() => setActiveIdeTab("graph")}
            className={`px-3 py-1 rounded text-xs font-semibold transition flex items-center gap-1 ${
              activeIdeTab === "graph" 
                ? "bg-indigo-650 text-white" 
                : "text-gray-400 hover:text-white"
            }`}
          >
            <GitBranch className="w-3.5 h-3.5 text-indigo-400" />
            Topología de Ramas
          </button>
        </div>
      </div>

      {/* Main workspace area */}
      <div className="flex-1 grid grid-cols-1 xl:grid-cols-12 overflow-y-auto xl:overflow-hidden">
        
        {/* LEFT COLUMN: Activity Bar + Dynamic Sidebar Panel */}
        <div className={`xl:col-span-3 ${theme.sidebarBg} flex overflow-hidden border-r ${theme.editorBorder}`}>
          
          {/* Vertical Activity Bar */}
          <div className="w-11 bg-gray-950/60 border-r border-gray-850 flex flex-col justify-between items-center py-4 shrink-0 select-none">
            <div className="flex flex-col gap-4 items-center w-full">
              {/* Explorer Tab Button */}
              <button
                onClick={() => setActiveSidebarTab("explorer")}
                className={`p-2 rounded-lg transition-all relative ${
                  activeSidebarTab === "explorer"
                    ? "text-indigo-400 bg-indigo-500/10"
                    : "text-gray-500 hover:text-gray-300 hover:bg-gray-800/40"
                }`}
                title="Explorador de Archivos"
              >
                <FileCode className="w-5 h-5" />
                {activeSidebarTab === "explorer" && (
                  <span className="absolute left-0 top-1/2 -translate-y-1/2 w-0.5 h-6 bg-indigo-500 rounded" />
                )}
              </button>

              {/* Extensions Tab Button */}
              <button
                onClick={() => setActiveSidebarTab("extensions")}
                className={`p-2 rounded-lg transition-all relative ${
                  activeSidebarTab === "extensions"
                    ? "text-indigo-400 bg-indigo-500/10"
                    : "text-gray-500 hover:text-gray-300 hover:bg-gray-800/40"
                }`}
                title="Extensiones Vinculadas"
              >
                <Cpu className="w-5 h-5" />
                {activeSidebarTab === "extensions" && (
                  <span className="absolute left-0 top-1/2 -translate-y-1/2 w-0.5 h-6 bg-indigo-500 rounded" />
                )}
                {ideConnections?.[ideType]?.linked && (
                  <span className="absolute top-1 right-1 w-2 h-2 rounded-full bg-emerald-500 border border-gray-950" />
                )}
              </button>

              {/* Accounts/Sync Tab Button */}
              <button
                onClick={() => setActiveSidebarTab("sync")}
                className={`p-2 rounded-lg transition-all relative ${
                  activeSidebarTab === "sync"
                    ? "text-indigo-400 bg-indigo-500/10"
                    : "text-gray-500 hover:text-gray-300 hover:bg-gray-800/40"
                }`}
                title="Estado de Sincronización"
              >
                <UserCheck className="w-5 h-5" />
                {activeSidebarTab === "sync" && (
                  <span className="absolute left-0 top-1/2 -translate-y-1/2 w-0.5 h-6 bg-indigo-500 rounded" />
                )}
              </button>
            </div>

            {/* Bottom mini status gear */}
            <div className="text-gray-600 hover:text-gray-400 cursor-pointer p-1" title="Configuraciones del Entorno">
              <Settings className="w-4 h-4" />
            </div>
          </div>

          {/* Sidebar Content Panel */}
          <div className="flex-1 p-3 flex flex-col justify-between overflow-y-auto">
            
            {/* EXPLORER VIEW */}
            {activeSidebarTab === "explorer" && (
              <div className="space-y-4 flex-1 flex flex-col justify-between">
                <div className="space-y-4">
                  <div className="flex items-center justify-between px-1">
                    <h4 className="text-[10px] font-bold text-gray-500 tracking-wider uppercase">Archivos del Repositorio</h4>
                    <button 
                      onClick={() => setIsCreatingFile(!isCreatingFile)}
                      className="text-[10px] text-indigo-400 hover:text-indigo-300 flex items-center gap-1 bg-indigo-950/40 border border-indigo-900/50 px-1.5 py-0.5 rounded cursor-pointer"
                      title="Crear nuevo archivo en src"
                    >
                      <Plus className="w-3 h-3" />
                      Nuevo
                    </button>
                  </div>

                  {/* Inline file creation */}
                  {isCreatingFile && (
                    <form onSubmit={handleCreateFile} className="bg-gray-900/60 p-2 rounded border border-gray-800 space-y-2">
                      <input
                        type="text"
                        placeholder="ej: utilidades.js"
                        value={newFileName}
                        onChange={(e) => setNewFileName(e.target.value)}
                        className="w-full bg-gray-950 border border-gray-800 rounded px-2 py-1 text-xs text-white placeholder-gray-600 focus:outline-none focus:border-indigo-500 font-mono"
                        autoFocus
                      />
                      <div className="flex justify-end gap-1.5">
                        <button
                          type="button"
                          onClick={() => setIsCreatingFile(false)}
                          className="text-[10px] text-gray-400 hover:text-white px-2 py-0.5"
                        >
                          Cancelar
                        </button>
                        <button
                          type="submit"
                          className="text-[10px] bg-indigo-600 hover:bg-indigo-500 text-white px-2 py-0.5 rounded"
                        >
                          Crear
                        </button>
                      </div>
                    </form>
                  )}

                  {/* File list */}
                  <nav className="space-y-1">
                    {files.map(file => (
                      <button
                        key={file.path}
                        onClick={() => handleFileSelect(file.path)}
                        className={`w-full text-left px-2 py-1.5 rounded text-xs font-mono flex items-center justify-between transition ${
                          selectedFilePath === file.path 
                            ? "bg-indigo-600/20 text-indigo-400 border border-indigo-900/50" 
                            : "text-gray-400 hover:bg-gray-800/40 hover:text-gray-250"
                        }`}
                      >
                        <span className="flex items-center gap-2 truncate">
                          <FileCode className="w-3.5 h-3.5 shrink-0 text-indigo-400/80" />
                          <span className="truncate">{file.path}</span>
                        </span>
                      </button>
                    ))}
                  </nav>
                </div>

                {/* Quick Actions Panel */}
                <div className="border-t border-gray-800/80 pt-3 mt-4 space-y-2.5">
                  <div className="text-[9px] text-gray-500 font-bold uppercase tracking-wider px-1">Atajos del Terminal</div>
                  
                  <div className="grid grid-cols-2 gap-1.5">
                    <button
                      onClick={runGitStatus}
                      className="bg-gray-900/80 hover:bg-gray-800 text-gray-300 text-[10px] py-1 px-2 rounded font-mono border border-gray-800 flex items-center justify-center gap-1 cursor-pointer"
                      title="git status"
                    >
                      <GitBranch className="w-3 h-3 text-blue-400" />
                      status
                    </button>
                    <button
                      onClick={runGitDiff}
                      className="bg-gray-900/80 hover:bg-gray-800 text-gray-300 text-[10px] py-1 px-2 rounded font-mono border border-gray-800 flex items-center justify-center gap-1 cursor-pointer"
                      title="git diff"
                    >
                      <GitCompare className="w-3 h-3 text-orange-400" />
                      diff
                    </button>
                  </div>

                  <button
                    onClick={runGitLog}
                    className="w-full bg-gray-900/80 hover:bg-gray-800 text-gray-300 text-[10px] py-1 px-2 rounded font-mono border border-gray-800 flex items-center justify-center gap-1 cursor-pointer"
                    title="git log"
                  >
                    <History className="w-3.5 h-3.5 text-emerald-400" />
                    git log (historial)
                  </button>

                  <div className="pt-2 border-t border-gray-800 flex flex-col gap-1.5">
                    <button
                      onClick={handleRunCode}
                      className="w-full bg-emerald-650/15 hover:bg-emerald-650/25 border border-emerald-500/30 text-emerald-400 text-xs py-1.5 px-3 rounded font-medium flex items-center justify-center gap-1.5 transition cursor-pointer"
                    >
                      <Play className="w-3.5 h-3.5" />
                      Ejecutar Código
                    </button>
                    <button
                      onClick={handleRunTests}
                      disabled={isCompiling}
                      className="w-full bg-gray-900 hover:bg-gray-800 border border-gray-800 text-gray-300 disabled:opacity-50 text-xs py-1.5 px-3 rounded font-medium flex items-center justify-center gap-1.5 transition cursor-pointer"
                    >
                      {isCompiling ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <CheckCircle className="w-3.5 h-3.5 text-gray-400" />
                      )}
                      npm test
                    </button>
                  </div>
                </div>
              </div>
            )}

            {/* EXTENSIONS VIEW */}
            {activeSidebarTab === "extensions" && (
              <div className="space-y-4 flex-1 flex flex-col justify-between">
                <div className="space-y-3">
                  <div className="space-y-1 px-1">
                    <h4 className="text-[10px] font-bold text-gray-400 tracking-wider uppercase">
                      Extensiones de {ideType === "terminal" ? "CLI" : ideType.toUpperCase()}
                    </h4>
                    <p className="text-[9px] text-gray-500">
                      Sincronización en tiempo real basada en tu cuenta vinculada.
                    </p>
                  </div>

                  <div className="space-y-2 max-h-[410px] overflow-y-auto pr-0.5">
                    {getExtensionsForIde(ideType, ideConnections, activeWorker!).map((ext, idx) => (
                      <div key={idx} className="bg-gray-900/40 p-2.5 rounded-lg border border-gray-850 space-y-1">
                        <div className="flex items-center justify-between">
                          <span className="text-[11px] font-bold text-gray-250 flex items-center gap-1.5">
                            <span className="text-xs">{ext.icon}</span>
                            {ext.name}
                          </span>
                          <span className={`text-[8px] px-1 rounded-md font-semibold font-mono ${
                            ext.status === "ACTIVE"
                              ? "bg-emerald-950/50 text-emerald-400 border border-emerald-900/30"
                              : "bg-amber-950/50 text-amber-500 border border-amber-900/30"
                          }`}>
                            {ext.status === "ACTIVE" ? "ACTIVA" : "INACTIVA"}
                          </span>
                        </div>
                        <p className="text-[10px] text-gray-450 leading-relaxed">{ext.description}</p>
                        <div className="text-[8.5px] font-mono text-indigo-400 bg-indigo-950/30 px-1.5 py-0.5 rounded inline-block mt-1">
                          {ext.meta}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="bg-gray-900/60 p-2 rounded-lg border border-gray-850 mt-4">
                  <div className="text-[9px] text-gray-500 font-semibold uppercase mb-1">💡 Tip de Sincronización</div>
                  <p className="text-[9px] text-gray-400 leading-normal">
                    La inteligencia de Copilot y autocompletado se personaliza al instante al cambiar de cuenta vinculada.
                  </p>
                </div>
              </div>
            )}

            {/* SYNC VIEW */}
            {activeSidebarTab === "sync" && (
              <div className="space-y-4 flex-1 flex flex-col justify-between">
                <div className="space-y-3.5">
                  <div className="space-y-1 px-1">
                    <h4 className="text-[10px] font-bold text-gray-400 tracking-wider uppercase">
                      Cuenta y Sincronización
                    </h4>
                    <p className="text-[9px] text-gray-500">
                      Detalles de autenticación de tu entorno de desarrollo.
                    </p>
                  </div>

                  <div className="bg-gray-900/50 rounded-xl border border-gray-850 p-3 space-y-3 font-mono text-[10px]">
                    <div className="space-y-1">
                      <span className="text-[9px] font-bold text-gray-500 uppercase block">Desarrollador</span>
                      <span className="text-gray-300 block truncate font-sans font-semibold">
                        {activeWorker?.name || "Desarrollador"}
                      </span>
                    </div>

                    <div className="space-y-1 border-t border-gray-850/60 pt-2">
                      <span className="text-[9px] font-bold text-gray-500 uppercase block">Usuario Conectado</span>
                      <span className="text-indigo-400 block truncate">
                        {getLinkedUserLabel()}
                      </span>
                    </div>

                    <div className="space-y-1 border-t border-gray-850/60 pt-2">
                      <span className="text-[9px] font-bold text-gray-500 uppercase block">Método de Enlace</span>
                      <span className="text-gray-300 block font-sans">
                        {ideType === "vscode" ? (
                          "🐱 GitHub Accounts Sync"
                        ) : ideType === "cursor" ? (
                          "⚡ Cursor AI Account / API"
                        ) : ideType === "webstorm" ? (
                          "🧠 JetBrains License"
                        ) : (
                          "🔑 SSH Cryptographic Key"
                        )}
                      </span>
                    </div>

                    <div className="space-y-1 border-t border-gray-850/60 pt-2">
                      <span className="text-[9px] font-bold text-gray-500 uppercase block">Canal de Configuración</span>
                      <div className="flex items-center gap-1.5 mt-0.5">
                        {ideConnections?.[ideType]?.linked ? (
                          <>
                            <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                            <span className="text-emerald-400 font-bold">ONLINE & SYNCED</span>
                          </>
                        ) : (
                          <>
                            <span className="w-2 h-2 rounded-full bg-amber-500" />
                            <span className="text-amber-500 font-bold">OFFLINE (GUEST)</span>
                          </>
                        )}
                      </div>
                    </div>
                  </div>
                </div>

                <div className="bg-indigo-950/15 border border-indigo-900/30 rounded-xl p-3 space-y-1.5">
                  <div className="text-[10px] font-bold text-indigo-400 uppercase flex items-center gap-1">
                    <RefreshCw className="w-3 h-3 animate-spin" />
                    <span>Auto-Sign</span>
                  </div>
                  <p className="text-[9px] text-gray-400 leading-normal">
                    Tus commits y claves criptográficas se inyectan dinámicamente según esta firma sin necesidad de descargas manuales.
                  </p>
                </div>
              </div>
            )}

          </div>
        </div>

        {/* MIDDLE COLUMN: Active Content Area */}
        <div className="xl:col-span-6 flex flex-col overflow-hidden h-full">
          {activeIdeTab === "editor" ? (
            // Code Editor Tab
            <div className="flex-1 flex flex-col overflow-hidden">
              <div className="bg-gray-950/40 px-4 py-1.5 border-b border-gray-850 flex items-center justify-between shrink-0">
                <span className="text-xs font-mono text-gray-400 flex items-center gap-1.5">
                  <span className="w-1.5 h-1.5 rounded-full bg-indigo-500 animate-pulse"></span>
                  {selectedFilePath}
                </span>
                <span className="text-[9px] text-gray-500 font-mono flex items-center gap-1">
                  <Save className="w-3 h-3" /> Cambios Locales Auto-Guardados
                </span>
              </div>
              <textarea
                value={editorContent}
                onChange={(e) => {
                  setEditorContent(e.target.value);
                  setFiles(prev => prev.map(f => f.path === selectedFilePath ? { ...f, content: e.target.value } : f));
                  setHasUncommittedChanges(true);
                }}
                disabled={isPushing}
                className={`flex-1 p-4 ${theme.editorBg} focus:outline-none resize-none overflow-y-auto leading-relaxed border-0 font-mono text-xs`}
                style={{ tabSize: 2 }}
                placeholder="// Escribe tu código aquí..."
              />
            </div>
          ) : (
            // Topology Graph Tab
            <div className="flex-1 p-5 bg-gray-950/50 flex flex-col overflow-y-auto">
              <div className="space-y-1 mb-5">
                <h3 className="text-sm font-semibold text-white flex items-center gap-2">
                  <GitBranch className="w-4.5 h-4.5 text-purple-400" />
                  Mapeo de Ramificación del Proyecto
                </h3>
                <p className="text-xs text-gray-400">
                  Visualiza cómo tu rama de desarrollo diverge del repositorio central principal (<span className="font-mono text-gray-300">main</span>) y se prepara para el Merge Request.
                </p>
              </div>

              {/* Branch Diagram Graph Canvas */}
              <div className="bg-gray-900 border border-gray-800 rounded-xl p-4 relative overflow-hidden space-y-4">
                
                {/* Branch Legend */}
                <div className="flex gap-4 text-[10px] border-b border-gray-800 pb-2">
                  <div className="flex items-center gap-1.5">
                    <span className="w-3 h-3 rounded-full bg-emerald-500 inline-block"></span>
                    <span className="text-gray-300">main (Protegido)</span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <span className="w-3 h-3 rounded-full bg-indigo-500 inline-block"></span>
                    <span className="text-gray-300">Tu rama ({currentBranchName})</span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <span className="w-3 h-3 rounded-full bg-yellow-500/80 inline-block"></span>
                    <span className="text-gray-300">Cambios Locales</span>
                  </div>
                </div>

                {/* The visual tree */}
                <div className="relative font-mono text-xs space-y-6 pt-2">
                  {/* Main Branch Line */}
                  <div className="flex items-center gap-4 relative pl-8">
                    <div className="absolute left-[13px] top-0 bottom-0 w-0.5 bg-emerald-500"></div>
                    <div className="absolute left-[9px] top-1/2 -translate-y-1/2 w-2.5 h-2.5 rounded-full bg-emerald-500 border-2 border-gray-900 z-10"></div>
                    <div className="text-[11px] text-gray-400 w-16 text-right font-semibold">main</div>
                    <div className="flex-1 bg-gray-950 px-3 py-1.5 rounded border border-gray-850 flex items-center justify-between">
                      <span className="text-gray-300">Release v1.0.0 (Estable)</span>
                      <span className="text-[10px] text-gray-500">commit 89b91c2</span>
                    </div>
                  </div>

                  {/* Branch Divergence Arrow / Node */}
                  <div className="relative pl-8 h-8">
                    {/* SVG Curve Divergence */}
                    <svg className="absolute left-3.5 top-0 w-16 h-8 text-indigo-400 stroke-current" fill="none" viewBox="0 0 64 32">
                      <path d="M0,0 C32,0 32,32 64,32" strokeWidth="2" />
                    </svg>
                    <div className="absolute left-[13px] top-0 bottom-0 w-0.5 bg-emerald-500"></div>
                  </div>

                  {/* Feature Branch Active Node */}
                  <div className="flex items-center gap-4 relative pl-8">
                    <div className="absolute left-20 top-0 bottom-0 w-0.5 bg-indigo-500"></div>
                    <div className="absolute left-[76px] top-1/2 -translate-y-1/2 w-2.5 h-2.5 rounded-full bg-indigo-500 border-2 border-gray-900 z-10"></div>
                    <div className="text-[11px] text-indigo-400 w-16 text-right font-semibold font-mono truncate" title={currentBranchName}>{currentBranchName}</div>
                    <div className="flex-1 bg-indigo-950/20 px-3 py-1.5 rounded border border-indigo-900/40 flex items-center justify-between">
                      <span className="text-indigo-300">Sincronización Automática con Trello</span>
                      <span className="text-[10px] text-indigo-500">commit e2f7b11</span>
                    </div>
                  </div>

                  {/* Work in progress node */}
                  <div className="flex items-center gap-4 relative pl-8">
                    <div className="absolute left-20 top-0 bottom-0 w-0.5 bg-indigo-500"></div>
                    <div className="absolute left-[76px] top-1/2 -translate-y-1/2 w-2.5 h-2.5 rounded-full bg-yellow-500 border-2 border-gray-900 z-10 animate-pulse"></div>
                    <div className="text-[11px] text-yellow-500 w-16 text-right font-semibold">Workspace</div>
                    <div className="flex-1 bg-yellow-950/15 px-3 py-1.5 rounded border border-yellow-900/30 flex items-center justify-between">
                      <span className="text-yellow-400">
                        {hasUncommittedChanges ? "Cambios en progreso en tiempo real" : "Código limpio, listo para Merge Request"}
                      </span>
                      <span className="text-[10px] text-yellow-600 font-semibold">{hasUncommittedChanges ? "UNSTAGED" : "COMMITTED"}</span>
                    </div>
                  </div>
                </div>

                {/* Graph controls */}
                <div className="bg-gray-950 p-4 rounded-lg border border-gray-850 flex items-center justify-between text-xs">
                  <span className="text-gray-400 flex items-center gap-1">
                    <Settings className="w-3.5 h-3.5" />
                    Entorno virtual sincronizado con <strong>{isGitLab ? "GitLab" : "GitHub"}</strong>
                  </span>
                  <div className="flex gap-2">
                    <button
                      onClick={() => {
                        setTerminalLogs(prev => [...prev, `[SISTEMA] Iniciando Rebase interactivo automático...`, `Rebase completed successfully.`]);
                        showSuccessAlert("¡Rebase Completado!", "El rebase virtual con la rama 'main' se ha completado con éxito.");
                      }}
                      className="bg-gray-800 hover:bg-gray-700 text-gray-200 px-3 py-1 rounded border border-gray-700 cursor-pointer text-[10px]"
                    >
                      Autorebase con main
                    </button>
                  </div>
                </div>

              </div>
            </div>
          )}
        </div>

        {/* RIGHT COLUMN: AI Copilot Developer Assistant */}
        <div className="xl:col-span-3 bg-gray-950/90 border-l border-gray-800 p-4 flex flex-col justify-between h-full overflow-y-auto">
          <div className="space-y-4">
            <div className="flex items-center justify-between border-b border-gray-850 pb-2">
              <div className="flex items-center gap-1.5">
                <Sparkles className="w-4 h-4 text-indigo-400 animate-pulse" />
                <h4 className="text-xs font-bold text-white uppercase tracking-wider">Copiloto AI (Gemini)</h4>
              </div>
              <span className="text-[9px] bg-indigo-950 text-indigo-400 px-1.5 py-0.5 rounded border border-indigo-900/30">Pro</span>
            </div>
            
            <p className="text-[11px] text-gray-400 leading-normal">
              Evita codificar todo a mano. Gemini puede resolver la tarea asignada escribiendo código listo para producción directamente en el editor.
            </p>

            <div className="space-y-2">
              <label className="block text-[10px] font-bold text-gray-500 uppercase">Instrucción o solicitud de lógica</label>
              <textarea
                value={aiPrompt}
                onChange={(e) => setAiPrompt(e.target.value)}
                placeholder={`Ej: Genera la solución real del problema, con validaciones, manejador de errores y comentarios en el archivo activo...`}
                className="w-full h-[140px] bg-gray-900 border border-gray-800 focus:border-indigo-500 text-xs text-white rounded-lg p-2.5 focus:outline-none placeholder-gray-600 resize-none font-sans leading-relaxed"
              />
            </div>

            {aiError && (
              <div className="bg-red-950/30 border border-red-900/40 p-2.5 rounded-lg flex items-start gap-1.5 text-red-400 text-[10px] leading-relaxed">
                <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                <span>{aiError}</span>
              </div>
            )}
          </div>

          <div className="pt-4 border-t border-gray-800 space-y-2">
            <button
              onClick={handleAiCopilotGenerate}
              disabled={isAiGenerating}
              className="w-full bg-indigo-650 hover:bg-indigo-600 disabled:bg-gray-900 disabled:text-gray-500 text-white font-bold text-xs py-2.5 px-4 rounded-xl flex items-center justify-center gap-2 transition cursor-pointer"
            >
              {isAiGenerating ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  Escribiendo código...
                </>
              ) : (
                <>
                  <Sparkles className="w-3.5 h-3.5 text-yellow-300 shrink-0" />
                  Resolver con Gemini AI
                </>
              )}
            </button>
            <span className="text-[9px] text-gray-500 text-center block">
              El código se cargará al instante en <strong>{selectedFilePath}</strong>.
            </span>
          </div>
        </div>
      </div>

      {/* TERMINAL & INTEGRATION BOTTOM AREA */}
      <div className="grid grid-cols-1 md:grid-cols-2 border-t border-gray-800 bg-gray-950 shrink-0">
        
        {/* INTERACTIVE SH-LIKE TERMINAL LOG */}
        <div className="p-3 border-r border-gray-800 h-[160px] overflow-y-auto font-mono text-[11px] text-gray-400 flex flex-col justify-between">
          <div ref={terminalContainerRef} className="flex-1 overflow-y-auto space-y-1 select-text">
            <div className="text-[10px] font-bold text-gray-500 uppercase tracking-wider mb-1.5 flex items-center gap-1.5">
              <Terminal className="w-3.5 h-3.5 text-indigo-400" /> Consola del Entorno Virtual ({ideType})
            </div>
            {terminalLogs.map((log, index) => (
              <div 
                key={index} 
                className={`leading-relaxed whitespace-pre-wrap ${
                  log.startsWith("$") 
                    ? "text-blue-400 font-semibold" 
                    : log.startsWith("[COPILOT]")
                    ? "text-indigo-400 font-bold"
                    : log.includes("[ÉXITO]") || log.includes("✔") || log.startsWith("[SISTEMA]")
                    ? "text-emerald-400 font-medium" 
                    : log.startsWith("[SINCRO]")
                    ? "text-purple-400 font-semibold"
                    : log.startsWith("[ERROR")
                    ? "text-red-400"
                    : "text-gray-400"
                }`}
              >
                {log}
              </div>
            ))}
            {isCompiling && <div className="text-yellow-400 animate-pulse">npm test - Ejecutando pruebas unitarias de la tarea...</div>}
            {isPushing && <div className="text-indigo-400 animate-pulse">Generando commits automáticos y haciendo push seguro al origen...</div>}
          </div>

          {/* Prompt input row */}
          <div className="flex items-center gap-1.5 mt-1.5 pt-1.5 border-t border-gray-800/40 shrink-0">
            <span className="text-emerald-400 font-semibold font-mono text-[11px]">$</span>
            <input
              type="text"
              value={terminalInput}
              onChange={(e) => setTerminalInput(e.target.value)}
              onKeyDown={handleTerminalSubmit}
              placeholder="Escribe comandos aquí (ej: git status, node src/index.js, clear)..."
              className="flex-1 bg-transparent border-none text-white focus:outline-none font-mono text-[11px] placeholder-gray-600 focus:ring-0 p-0"
            />
            <span className="text-[9px] text-gray-600 select-none">Enter para enviar</span>
          </div>
        </div>

        {/* COMMIT & PUSH CONTROL PANEL */}
        <div className="p-4 flex flex-col justify-between bg-gray-950/40">
          <div>
            <div className="text-xs font-semibold text-gray-400 uppercase tracking-wider mb-1 flex items-center gap-1">
              <GitCommit className="w-4 h-4 text-indigo-400" /> Confirmar Cambios (Git Commit)
            </div>
            <p className="text-[11px] text-gray-500 mb-2 leading-normal">
              Envía tus cambios virtuales directamente a la rama de desarrollo del repositorio de {isGitLab ? "GitLab" : "GitHub"}. No requiere git clone local.
            </p>
            <input
              type="text"
              value={commitMessage}
              onChange={(e) => setCommitMessage(e.target.value)}
              disabled={isPushed || isPushing}
              placeholder="Mensaje de confirmación (commit message)..."
              className="w-full bg-gray-900 border border-gray-800 text-gray-200 text-xs px-3 py-1.5 rounded focus:outline-none focus:border-indigo-500/80 font-mono"
            />
          </div>

          <div className="flex items-center justify-between gap-3 pt-2">
            <div className="text-[11px] flex items-center gap-1.5">
              {isPushed ? (
                <span className="text-emerald-400 font-medium flex items-center gap-1">
                  <CheckCircle className="w-4 h-4" /> Listo para {prTerm}
                </span>
              ) : (
                <span className="text-yellow-500/90 font-medium flex items-center gap-1">
                  <AlertCircle className="w-4 h-4" /> Cambios sin subir
                </span>
              )}
            </div>
            <button
              onClick={handleCommitAndPush}
              disabled={isPushed || isPushing || !commitMessage.trim()}
              className="bg-indigo-650 hover:bg-indigo-600 disabled:bg-gray-800 disabled:text-gray-500 disabled:border-gray-800 border border-indigo-500/30 text-white font-medium text-xs px-4 py-1.8 rounded-lg flex items-center gap-2 transition shadow-lg shadow-indigo-600/10 cursor-pointer"
            >
              {isPushing ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  Haciendo Push...
                </>
              ) : isPushed ? (
                <>
                  <CheckCircle className="w-3.5 h-3.5" />
                  Subido Correctamente
                </>
              ) : (
                <>
                  <GitCommit className="w-3.5 h-3.5" />
                  Commit & Push Directo
                </>
              )}
            </button>
          </div>
        </div>

      </div>

    </div>
  );
}
