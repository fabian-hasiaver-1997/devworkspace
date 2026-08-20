/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useRef } from "react";
import { motion, AnimatePresence } from "motion/react";
import { 
  GitBranch, 
  GitPullRequest, 
  Users, 
  CheckSquare, 
  RefreshCw, 
  UserPlus, 
  ExternalLink, 
  CheckCircle, 
  ArrowRight,
  GitFork,
  MessageSquare,
  AlertCircle,
  Mail,
  Send,
  ChevronLeft,
  ChevronRight,
  Folder,
  Calendar,
  Code,
  Search,
  X,
  Slack,
  ShieldCheck,
  Activity,
  Github,
  Gitlab,
  Layout,
  AlertTriangle,
  PieChart,
  TrendingUp,
  Clock,
  Settings,
  PlayCircle,
  FileText,
  Layers
} from "lucide-react";
import { Task, WorkerProfile, BranchLog, AppConfig, ChatMessage } from "../types";
import { apiFetch } from "../lib/apiClient";
import { showSuccessAlert, showErrorAlert, showWarningAlert } from "../lib/sweetalert";
import LeaderSummaryZone from "./LeaderSummaryZone";
import LeaderAlertsZone from "./LeaderAlertsZone";
import LeaderTeamZone from "./LeaderTeamZone";
import LeaderActivityZone from "./LeaderActivityZone";
import LeaderMetricsZone from "./LeaderMetricsZone";
import LeaderTodayZone from "./LeaderTodayZone";
import LeaderTasksZone from "./LeaderTasksZone";
import LeaderNotificationsZone from "./LeaderNotificationsZone";
import { SlackChat } from "./SlackChat";

interface LeaderDashboardProps {
  tasks: Task[];
  workers: WorkerProfile[];
  logs: BranchLog[];
  config: AppConfig;
  messages: ChatMessage[];
  onAssignTask: (taskId: string, workerId: string) => Promise<{ success: boolean; message: string }>;
  onCreatePR: (taskId: string) => Promise<{ success: boolean; message: string }>;
  onRefreshTrello: () => Promise<{ success: boolean; message: string }>;
  onInviteCollaborator: (username: string, name: string, email?: string, provider?: "github" | "gitlab") => Promise<{ success: boolean; message: string }>;
  onCreateTask: (title: string, description: string) => Promise<{ success: boolean; message: string }>;
  onSaveConfig: (newConfig: Partial<AppConfig>) => Promise<boolean>;
  onRefreshState: () => Promise<void>;
  onNavigateToConfig?: () => void;
}

export default function LeaderDashboard({
  tasks,
  workers,
  logs,
  config,
  messages,
  onAssignTask,
  onCreatePR,
  onRefreshTrello,
  onInviteCollaborator,
  onCreateTask,
  onSaveConfig,
  onRefreshState,
  onNavigateToConfig
}: LeaderDashboardProps) {
  const isGitLab = config.gitProvider === "gitlab";
  const rawGitOwner = isGitLab ? config.gitlabOwner : config.githubOwner;
  const rawGitRepo = isGitLab ? config.gitlabRepo : config.githubRepo;
  const rawTrelloBoard = config.trelloBoardId;

  const isGitLinked = !!(rawGitOwner && rawGitOwner.trim());
  const isTrelloLinked = !!(rawTrelloBoard && rawTrelloBoard.trim());
  const isFullyLinked = isGitLinked && isTrelloLinked;

  const gitOwner = isGitLinked ? rawGitOwner!.trim() : "";
  const gitRepo = isGitLinked ? (rawGitRepo?.trim() || "sin-repositorio") : "sin-repositorio";
  const trelloBoard = isTrelloLinked ? rawTrelloBoard!.trim() : "sin-tablero";
  const gitPlatformName = isGitLab ? "GitLab" : "GitHub";
  const prTerm = isGitLab ? "MR" : "PR";
  const pullRequestTerm = isGitLab ? "Merge Request" : "Pull Request";

  const [selectedTaskForAssign, setSelectedTaskForAssign] = useState<Task | null>(null);
  const [assigneeId, setAssigneeId] = useState<string>("");
  const [syncing, setSyncing] = useState(false);
  const [processingId, setProcessingId] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<{ text: string; isError: boolean } | null>(null);

  // Slack Chat State
  const [activeChannel, setActiveChannel] = useState("#general");
  const [slackMessageText, setSlackMessageText] = useState("");
  const [isMobileChatOpen, setIsMobileChatOpen] = useState(false);
  const [chatSending, setChatSending] = useState(false);

  const [hasUnread, setHasUnread] = useState(false);
  const prevMessagesLength = useRef(0);
  const prevSlackUsername = useRef(config.leaderSlackUsername);

  const chatContainerRef = useRef<HTMLDivElement | null>(null);

  // Filter messages for current channel at component level
  const filteredMessages = config.leaderSlackUsername
    ? messages.filter(msg => {
        const msgChan = msg.channel || (msg.isSystem ? "#alertas-bot" : "#general");
        return msgChan === activeChannel;
      })
    : [];

  // Reset/Initialize notification state when slack linked status changes
  useEffect(() => {
    if (config.leaderSlackUsername !== prevSlackUsername.current) {
      setHasUnread(false);
      prevMessagesLength.current = messages.length;
      prevSlackUsername.current = config.leaderSlackUsername;
      return;
    }

    if (!config.leaderSlackUsername) {
      setHasUnread(false);
    }
  }, [config.leaderSlackUsername, messages.length]);

  // Track unread messages
  useEffect(() => {
    if (!config.leaderSlackUsername) return;

    if (isMobileChatOpen) {
      setHasUnread(false);
      prevMessagesLength.current = messages.length;
    } else {
      if (messages.length > prevMessagesLength.current) {
        if (prevMessagesLength.current > 0) {
          setHasUnread(true);
        }
        prevMessagesLength.current = messages.length;
      }
    }
  }, [messages.length, isMobileChatOpen, config.leaderSlackUsername]);

  // Sync temp username if config updates from backend
  useEffect(() => {
    if (chatContainerRef.current) {
      chatContainerRef.current.scrollTop = chatContainerRef.current.scrollHeight;
    }
  }, [messages, isMobileChatOpen, activeChannel]);


  const handleSendSlackMessage = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!slackMessageText.trim() || chatSending) return;

    // Check if Slack username is set
    if (!config.leaderSlackUsername) {
      showWarningAlert("Usuario Requerido", "Por favor, ingresa y guarda tu usuario de Slack antes de enviar mensajes.");
      return;
    }

    setChatSending(true);
    try {
      const response = await apiFetch("/api/messages", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          senderId: "leader",
          senderName: `${config.leaderName || "Líder de Proyecto"} (${config.leaderSlackUsername})`,
          senderAvatarUrl: config.leaderAvatarUrl || "https://images.unsplash.com/photo-1519085360753-af0119f7cbe7?w=150&auto=format&fit=crop&q=80",
          text: slackMessageText,
          channel: activeChannel
        })
      });
      if (response.ok) {
        setSlackMessageText("");
        await onRefreshState();
      }
    } catch (error) {
      console.error("Error sending Slack message:", error);
    } finally {
      setChatSending(false);
    }
  };

  const handleApproveWorker = async (workerId: string, isApproved: boolean) => {
    try {
      const res = await apiFetch("/api/workers/approve", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ workerId, isApproved })
      });
      if (res.ok) {
        await onRefreshState();
        showSuccessAlert(
          isApproved ? "¡Developer Autorizado!" : "Acceso Revocado",
          isApproved 
            ? "El desarrollador ahora puede iniciar sesión en la plataforma."
            : "Se ha revocado el acceso del desarrollador correctamente."
        );
      } else {
        showErrorAlert("Error", "No se pudo cambiar el estado de autorización.");
      }
    } catch (e) {
      console.error(e);
      showErrorAlert("Error", "Error de comunicación con el servidor.");
    }
  };

  // Carousel State & Data
  const [currentProjectIndex, setCurrentProjectIndex] = useState(0);
  
  const [activeProjectId, setActiveProjectId] = useState<string>(() => {
    return localStorage.getItem("devworkspace_active_project_id") || "proj-1";
  });

  const [projects, setProjects] = useState<any[]>(() => {
    const saved = localStorage.getItem("devworkspace_projects");
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) {
          const valid = parsed.filter((p: any) => 
            p && 
            p.id && 
            !p.id.startsWith("proj-repo-") && 
            p.name !== "Proyecto_front" && 
            p.name !== "Proyecto_back" &&
            p.repository && 
            p.repository !== "sin-repositorio" && 
            p.repository !== "No configurado" &&
            p.repository !== "Sin repositorio vinculado"
          );
          if (valid.length > 0) return valid;
        }
      } catch (e) {
        console.error("Error parsing saved projects:", e);
      }
    }
    if (isGitLinked) {
      return [
        {
          id: "proj-1",
          name: "DevWorkspace Automator",
          description: `Sincronizador automático de flujos de trabajo e integraciones bilaterales entre tableros de Trello y repositorios de ${gitPlatformName}.`,
          repository: `${gitOwner}/${gitRepo}`,
          trelloBoard: isTrelloLinked ? trelloBoard : "Sin tablero vinculado",
          techStack: ["React", "TypeScript", "Node.js", "Express", `${gitPlatformName} API`, "Trello API"],
          tasksCount: tasks.length,
          workersCount: workers.length,
          progress: tasks.length > 0 ? Math.round((tasks.filter(t => t.assigneeId && (t.workerCompleted || t.listId === config.trelloDoneListId || t.listId === "list-done")).length / tasks.length) * 100) : 0,
          status: "Activo y Sincronizado",
          role: "Líder de Proyecto (Creador)",
          isActive: true,
          color: "from-indigo-600 to-blue-600"
        }
      ];
    }
    return [];
  });

  const [localProjectTasks, setLocalProjectTasks] = useState<Record<string, Task[]>>(() => {
    const saved = localStorage.getItem("devworkspace_local_tasks");
    if (saved) {
      try {
        return JSON.parse(saved);
      } catch (e) {
        console.error("Error parsing saved tasks:", e);
      }
    }
    return {};
  });

  // Effects to synchronize back to LocalStorage when changed
  useEffect(() => {
    localStorage.setItem("devworkspace_active_project_id", activeProjectId);
  }, [activeProjectId]);

  useEffect(() => {
    localStorage.setItem("devworkspace_projects", JSON.stringify(projects));
  }, [projects]);

  useEffect(() => {
    localStorage.setItem("devworkspace_local_tasks", JSON.stringify(localProjectTasks));
  }, [localProjectTasks]);

  // Project Creation State
  const [showCreateProject, setShowCreateProject] = useState(false);
  const [newProjName, setNewProjName] = useState("");
  const [newProjDesc, setNewProjDesc] = useState("");
  const [newProjRepo, setNewProjRepo] = useState("");
  const [newProjTrello, setNewProjTrello] = useState("");
  const [newProjTech, setNewProjTech] = useState("");
  const [newProjRole, setNewProjRole] = useState("Líder de Proyecto");

  // Active Leader Command Center Zone/Tab: "resumen" | "alertas" | "equipo" | "actividad" | "metricas" | "buzon"
  const [leaderActiveZone, setLeaderActiveZone] = useState<"resumen" | "alertas" | "equipo" | "actividad" | "metricas" | "buzon">("resumen");

  // Virtual Mailbox States
  const [outboxEmails, setOutboxEmails] = useState<any[]>([]);
  const [selectedEmail, setSelectedEmail] = useState<any | null>(null);
  const [loadingEmails, setLoadingEmails] = useState(false);
  const [emailSearchQuery, setEmailSearchQuery] = useState("");
  const [emailViewMode, setEmailViewMode] = useState<"html" | "text">("html");

  const fetchOutboxEmails = async () => {
    setLoadingEmails(true);
    try {
      const res = await apiFetch("/api/email-outbox");
      if (res.ok) {
        const data = await res.json();
        const loaded = data.emails || [];
        const reversed = [...loaded].reverse();
        setOutboxEmails(reversed);
        if (reversed.length > 0) {
          setSelectedEmail((prevSelected: any) => {
            if (prevSelected) {
              const stillExists = reversed.find((e: any) => e.id === prevSelected.id);
              if (stillExists) return stillExists;
            }
            return reversed[0];
          });
        }
      }
    } catch (err) {
      console.error("Error fetching outbox emails:", err);
    } finally {
      setLoadingEmails(false);
    }
  };

  useEffect(() => {
    if (leaderActiveZone === "buzon") {
      fetchOutboxEmails();
    }
  }, [leaderActiveZone]);

  // AI Assistant states
  const [aiReport, setAiReport] = useState<string>("");
  const [aiPredictions, setAiPredictions] = useState<any>(null);
  const [loadingAiReport, setLoadingAiReport] = useState(false);

  // Daily Objectives Checklist State (Saved in LocalStorage per Leader so they persist and can be checked manually)
  const [dailyObjectives, setDailyObjectives] = useState<Record<string, boolean>>(() => {
    const saved = localStorage.getItem("leader_daily_objs");
    if (saved) {
      try { return JSON.parse(saved); } catch(e) {}
    }
    return {
      sync: false,
      assign: false,
      approve: false,
      pr: false
    };
  });

  const handleToggleObjective = (key: string) => {
    const next = { ...dailyObjectives, [key]: !dailyObjectives[key] };
    setDailyObjectives(next);
    localStorage.setItem("leader_daily_objs", JSON.stringify(next));
  };

  const fetchLeaderAiAssist = async () => {
    setLoadingAiReport(true);
    try {
      const response = await apiFetch("/api/ai/leader-assist", {
        method: "POST",
        headers: { "Content-Type": "application/json" }
      });
      if (response.ok) {
        const data = await response.json();
        if (data.success) {
          setAiReport(data.summary);
          setAiPredictions(data.predictions);
        }
      }
    } catch (e) {
      console.error("Error fetching AI leader assistance:", e);
    } finally {
      setLoadingAiReport(false);
    }
  };

  useEffect(() => {
    fetchLeaderAiAssist();
  }, [tasks.length, workers.length]);

  // GitHub Repositories for selection and main projects in real-time
  const [githubRepos, setGithubRepos] = useState<{ name: string; full_name: string; description: string }[]>([]);
  const [loadingRepos, setLoadingRepos] = useState(false);
  const [reposError, setReposError] = useState<string | null>(null);

  const fetchGithubRepos = async () => {
    setLoadingRepos(true);
    setReposError(null);
    try {
      const res = await apiFetch("/api/github/repos");
      const data = await res.json();
      if (res.ok && data.success && Array.isArray(data.repos)) {
        setGithubRepos(data.repos);
      } else {
        setReposError(data.error || `No se pudieron obtener los repositorios de ${gitPlatformName}.`);
      }
    } catch (err: any) {
      setReposError("Error al conectar con el servidor para obtener los repositorios.");
    } finally {
      setLoadingRepos(false);
    }
  };

  // Sync projects and repos in real-time when owner config changes or on mount
  useEffect(() => {
    fetchGithubRepos();
  }, [gitOwner, gitRepo, config.gitProvider]);

  // Keep index within bounds if project list size changes
  useEffect(() => {
    if (currentProjectIndex >= projects.length) {
      setCurrentProjectIndex(0);
    }
  }, [projects.length, currentProjectIndex]);

  // Determine which tasks list to use
  const currentTasks = activeProjectId === "proj-1"
    ? tasks
    : (localProjectTasks[activeProjectId] || []);

  const [taskSearchQuery, setTaskSearchQuery] = useState("");
  const [logSearchQuery, setLogSearchQuery] = useState("");

  // Filter tasks by search query if any
  const filteredTasks = currentTasks.filter(t => {
    if (!taskSearchQuery.trim()) return true;
    const query = taskSearchQuery.toLowerCase();
    const titleMatch = t.title.toLowerCase().includes(query);
    const descMatch = (t.description || "").toLowerCase().includes(query);
    const idMatch = t.id.toLowerCase().includes(query);
    const dev = workers.find(w => w.id === t.assigneeId);
    const devMatch = dev ? (
      dev.name.toLowerCase().includes(query) || 
      (dev.githubUsername && dev.githubUsername.toLowerCase().includes(query)) ||
      (dev.gitlabUsername && dev.gitlabUsername.toLowerCase().includes(query))
    ) : false;
    const branchMatch = t.branchName ? t.branchName.toLowerCase().includes(query) : false;
    return titleMatch || descMatch || idMatch || devMatch || branchMatch;
  });

  // Organize tasks by columns
  const todoTasks = filteredTasks.filter(t => !t.assigneeId || t.listId === config.trelloToDoListId || t.listId === "list-todo");
  const inProgressTasks = filteredTasks.filter(t => t.assigneeId && !t.workerCompleted && (t.listId === config.trelloInProgressListId || t.listId === "list-inprogress"));
  const doneTasks = filteredTasks.filter(t => t.assigneeId && (t.workerCompleted || t.listId === config.trelloDoneListId || t.listId === "list-done"));

  const completedCount = doneTasks.length;
  const totalCount = currentTasks.length;

  const mappedProjects = isGitLinked
    ? (projects.length > 0
        ? projects
            .filter(p => p.id === "proj-1" || (p.repository && p.repository !== "sin-repositorio" && p.repository !== "No configurado" && p.repository !== "Sin repositorio vinculado" && !p.id.startsWith("proj-repo-") && p.name !== "Proyecto_front" && p.name !== "Proyecto_back"))
            .map(p => {
              if (p.id === "proj-1") {
                const realCompleted = tasks.filter(t => t.assigneeId && (t.workerCompleted || t.listId === config.trelloDoneListId || t.listId === "list-done")).length;
                const realProgress = tasks.length > 0 ? Math.round((realCompleted / tasks.length) * 100) : 0;
                return {
                  ...p,
                  name: p.name || "DevWorkspace Automator",
                  description: `Sincronizador automático de flujos de trabajo e integraciones bilaterales entre tableros de Trello y repositorios de ${gitPlatformName}.`,
                  repository: `${gitOwner}/${gitRepo}`,
                  trelloBoard: isTrelloLinked ? trelloBoard : "Sin tablero vinculado",
                  tasksCount: tasks.length,
                  workersCount: workers.length,
                  progress: realProgress,
                  status: isFullyLinked ? (activeProjectId === "proj-1" ? "Activo y Sincronizado" : "Inactivo") : "Activo",
                  isActive: activeProjectId === "proj-1"
                };
              }
              const projTasks = localProjectTasks[p.id] || [];
              const projCompleted = projTasks.filter(t => t.assigneeId && (t.workerCompleted || t.listId === "list-done" || t.listId === "list-completed")).length;
              const projProgress = projTasks.length > 0 ? Math.round((projCompleted / projTasks.length) * 100) : 0;
              return {
                ...p,
                tasksCount: projTasks.length,
                workersCount: projTasks.some(t => t.assigneeId) ? new Set(projTasks.map(t => t.assigneeId).filter(Boolean)).size : 0,
                progress: projProgress,
                status: activeProjectId === p.id ? "Activo y Sincronizado" : "Inactivo",
                isActive: activeProjectId === p.id
              };
            })
        : [
            {
              id: "proj-1",
              name: "DevWorkspace Automator",
              description: `Sincronizador automático de flujos de trabajo e integraciones bilaterales entre tableros de Trello y repositorios de ${gitPlatformName}.`,
              repository: `${gitOwner}/${gitRepo}`,
              trelloBoard: isTrelloLinked ? trelloBoard : "Sin tablero vinculado",
              techStack: ["React", "TypeScript", "Node.js", "Express", `${gitPlatformName} API`, "Trello API"],
              tasksCount: tasks.length,
              workersCount: workers.length,
              progress: tasks.length > 0 ? Math.round((tasks.filter(t => t.assigneeId && (t.workerCompleted || t.listId === config.trelloDoneListId || t.listId === "list-done")).length / tasks.length) * 100) : 0,
              status: "Activo y Sincronizado",
              role: "Líder de Proyecto (Creador)",
              isActive: true,
              color: "from-indigo-600 to-blue-600"
            }
          ])
    : [];

  const assignedProjects = mappedProjects;
  const activeProject = assignedProjects.find(p => p.id === activeProjectId) || assignedProjects[0];

  // Invitation Form State
  const [inviteGithubUsername, setInviteGithubUsername] = useState("");
  const [inviteProvider, setInviteProvider] = useState<"github" | "gitlab">("github");
  const [inviteName, setInviteName] = useState("");
  const [inviteEmail, setInviteEmail] = useState("");
  const [inviting, setInviting] = useState(false);

  // Task Creation Form State
  const [showCreateTask, setShowCreateTask] = useState(false);
  const [newTaskTitle, setNewTaskTitle] = useState("");
  const [newTaskDesc, setNewTaskDesc] = useState("");
  const [creatingTask, setCreatingTask] = useState(false);

  const handleCreateTaskSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTaskTitle.trim()) return;

    if (activeProjectId === "proj-1") {
      setCreatingTask(true);
      setStatusMessage(null);
      const result = await onCreateTask(newTaskTitle.trim(), newTaskDesc.trim());
      setCreatingTask(false);

      if (result.success) {
        setNewTaskTitle("");
        setNewTaskDesc("");
        setShowCreateTask(false);
      }

      setStatusMessage({
        text: result.message,
        isError: !result.success
      });
      window.scrollTo({ top: 0, behavior: "smooth" });
    } else {
      setCreatingTask(true);
      setTimeout(() => {
        const newTask: Task = {
          id: `task-sim-${Date.now()}`,
          title: newTaskTitle.trim(),
          description: newTaskDesc.trim(),
          listId: "list-todo",
          listName: "Por Hacer (To Do)",
          assigneeId: null,
          branchName: null,
          githubPrNumber: null,
          githubPrUrl: null,
          updatedAt: new Date().toISOString()
        };

        setLocalProjectTasks(prev => {
          const projectTasks = prev[activeProjectId] || [];
          return {
            ...prev,
            [activeProjectId]: [...projectTasks, newTask]
          };
        });

        setNewTaskTitle("");
        setNewTaskDesc("");
        setShowCreateTask(false);
        setCreatingTask(false);

        setStatusMessage({
          text: `Tarea "${newTask.title}" creada en el tablero Trello.`,
          isError: false
        });
        window.scrollTo({ top: 0, behavior: "smooth" });
      }, 500);
    }
  };

  const handleSyncTrello = async () => {
    setSyncing(true);
    setStatusMessage(null);
    const result = await onRefreshTrello();
    setSyncing(false);
    setStatusMessage({
      text: result.message,
      isError: !result.success
    });
    setTimeout(() => setStatusMessage(null), 5000);
  };

  const handleInviteSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!inviteGithubUsername || !inviteName) return;

    setInviting(true);
    setStatusMessage(null);
    const result = await onInviteCollaborator(inviteGithubUsername.trim(), inviteName.trim(), inviteEmail.trim() || undefined, inviteProvider);
    setInviting(false);

    if (result.success) {
      setInviteGithubUsername("");
      setInviteName("");
      setInviteEmail("");
    }

    setStatusMessage({
      text: result.message,
      isError: !result.success
    });
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const handleAssignSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedTaskForAssign || !assigneeId) return;

    if (activeProjectId === "proj-1") {
      setProcessingId(selectedTaskForAssign.id);
      setStatusMessage(null);
      const result = await onAssignTask(selectedTaskForAssign.id, assigneeId);
      setProcessingId(null);
      setSelectedTaskForAssign(null);
      setAssigneeId("");

      setStatusMessage({
        text: result.message,
        isError: !result.success
      });
      setTimeout(() => setStatusMessage(null), 6000);
    } else {
      setProcessingId(selectedTaskForAssign.id);
      const workerName = workers.find(w => w.id === assigneeId)?.name || assigneeId;
      setTimeout(() => {
        setLocalProjectTasks(prev => {
          const projectTasks = prev[activeProjectId] || [];
          return {
            ...prev,
            [activeProjectId]: projectTasks.map(t => 
              t.id === selectedTaskForAssign.id 
                ? { ...t, assigneeId, listId: "list-inprogress", listName: "En Progreso" } 
                : t
            )
          };
        });
        setProcessingId(null);
        setSelectedTaskForAssign(null);
        setAssigneeId("");
        setStatusMessage({
          text: `Tarea asignada a ${workerName} exitosamente.`,
          isError: false
        });
        setTimeout(() => setStatusMessage(null), 4000);
      }, 500);
    }
  };

  const handleCreatePullRequest = async (taskId: string) => {
    if (activeProjectId === "proj-1") {
      setProcessingId(taskId);
      setStatusMessage(null);
      const result = await onCreatePR(taskId);
      setProcessingId(null);

      setStatusMessage({
        text: result.message,
        isError: !result.success
      });
      setTimeout(() => setStatusMessage(null), 6000);
    } else {
      setProcessingId(taskId);
      setTimeout(() => {
        const prNum = Math.floor(Math.random() * 50) + 1;
        const generatedPrUrl = isGitLab
          ? `https://gitlab.com/${activeProject?.repository}/-/merge_requests/${prNum}`
          : `https://github.com/${activeProject?.repository}/pull/${prNum}`;

        setLocalProjectTasks(prev => {
          const projectTasks = prev[activeProjectId] || [];
          return {
            ...prev,
            [activeProjectId]: projectTasks.map(t => 
              t.id === taskId 
                ? { 
                    ...t, 
                    githubPrNumber: prNum, 
                    githubPrUrl: generatedPrUrl,
                    branchName: `feature/task-${t.id.slice(-4)}`
                  } 
                : t
            )
          };
        });
        setProcessingId(null);
        setStatusMessage({
          text: `${pullRequestTerm} #${prNum} creado con éxito para la rama del proyecto.`,
          isError: false
        });
        setTimeout(() => setStatusMessage(null), 4000);
      }, 500);
    }
  };

  const handleAssignTask = async () => {
    await handleAssignSubmit({ preventDefault: () => {} } as any);
  };

  const handleCreatePR = async (taskId: string) => {
    await handleCreatePullRequest(taskId);
  };

  const handleCreateProjectSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newProjName.trim()) return;

    const colors = [
      "from-teal-600 to-emerald-600",
      "from-rose-600 to-pink-600",
      "from-cyan-600 to-blue-600",
      "from-fuchsia-600 to-purple-600",
      "from-yellow-600 to-amber-600"
    ];
    const randomColor = colors[Math.floor(Math.random() * colors.length)];

    const newProject = {
      id: `proj-${Date.now()}`,
      name: newProjName.trim(),
      description: newProjDesc.trim() || "Proyecto registrado manualmente por el líder.",
      repository: newProjRepo.trim() || "empresa-core/nuevo-repositorio",
      trelloBoard: newProjTrello.trim() || "board-custom-999",
      techStack: newProjTech ? newProjTech.split(",").map(t => t.trim()).filter(Boolean) : ["React", "TypeScript", "Tailwind CSS"],
      tasksCount: 0,
      workersCount: 0,
      progress: 0,
      status: "Inactivo",
      role: newProjRole.trim(),
      isActive: false,
      color: randomColor
    };

    setProjects(prev => [...prev, newProject]);
    
    // Auto-focus the newly created project
    setCurrentProjectIndex(projects.length);
    
    // Clear fields
    setNewProjName("");
    setNewProjDesc("");
    setNewProjRepo("");
    setNewProjTrello("");
    setNewProjTech("");
    setNewProjRole("Líder de Proyecto");
    setShowCreateProject(false);

    setStatusMessage({
      text: `Proyecto "${newProject.name}" registrado con éxito.`,
      isError: false
    });
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const handleDeleteProject = (projectId: string) => {
    if (projectId === "proj-1") {
      setStatusMessage({
        text: "No se puede eliminar el proyecto sincronizado principal.",
        isError: true
      });
      setTimeout(() => setStatusMessage(null), 4000);
      return;
    }

    const remaining = projects.filter(p => p.id !== projectId);
    setProjects(remaining);
    setCurrentProjectIndex(0);
    
    if (activeProjectId === projectId) {
      if (remaining.length > 0) {
        setActiveProjectId(remaining[0].id);
      } else {
        setActiveProjectId("");
      }
    }

    setStatusMessage({
      text: "Proyecto eliminado exitosamente.",
      isError: false
    });
    setTimeout(() => setStatusMessage(null), 4000);
  };

  const renderSlackChat = () => {
    if (!config.leaderSlackUsername) {
      return (
        <div className="flex flex-col h-full bg-gray-900/90 border border-gray-800 rounded-2xl overflow-hidden shadow-xl min-h-[400px]">
          {/* Header simple for mobile close, if needed */}
          <div className="bg-gray-950 p-4 border-b border-gray-850 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Slack className="w-4 h-4 text-gray-500" />
              <span className="text-xs font-bold text-gray-400 font-mono">Slack</span>
            </div>
            {/* Mobile close button */}
            <button 
              onClick={() => setIsMobileChatOpen(false)}
              className="xl:hidden text-gray-400 hover:text-white p-1 rounded transition cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <div className="flex-1 flex flex-col items-center justify-center text-center px-6 py-8 bg-gray-950/20 space-y-4">
            <div className="w-12 h-12 rounded-full bg-gray-900/80 border border-gray-800 flex items-center justify-center text-gray-500 animate-pulse">
              <Slack className="w-6 h-6 text-indigo-400/80" />
            </div>
            <div className="space-y-1">
              <p className="text-xs font-semibold text-white">Canal de Slack Inactivo</p>
              <p className="text-[11px] text-gray-400 leading-relaxed max-w-[220px]">
                Vincula tu cuenta para comunicarte en tiempo real con el equipo de desarrollo.
              </p>
            </div>

            <div className="text-[11px] text-gray-400">
              Por favor, configura tu usuario de Slack en los Ajustes del Líder.
            </div>
          </div>
        </div>
      );
    }

    const channels = ["#general", "#desarrollo", "#alertas-bot", "#random"];

    return (
      <div className="flex flex-col h-full bg-gray-900/90 border border-gray-800 rounded-2xl overflow-hidden shadow-xl">
        {/* Slack Header */}
        <div className="bg-gray-950 p-4 border-b border-gray-850 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="w-2.5 h-2.5 rounded-full bg-indigo-500 animate-pulse"></div>
            <div>
              <h3 className="text-xs font-bold text-white tracking-wide uppercase font-mono flex items-center gap-1.5">
                {activeChannel}
              </h3>
              <p className="text-[9px] text-gray-500 font-mono">Slack Conectado • {filteredMessages.length} mensajes</p>
            </div>
          </div>
          
          {/* Mobile close button */}
          <button 
            onClick={() => setIsMobileChatOpen(false)}
            className="xl:hidden text-gray-400 hover:text-white p-1 rounded transition cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Channel Selector Row */}
        <div className="flex gap-1.5 px-3 py-2 bg-gray-950 border-b border-gray-850 overflow-x-auto scrollbar-thin scrollbar-thumb-gray-800 scrollbar-track-transparent">
          {channels.map(chan => (
            <button
              key={chan}
              onClick={() => setActiveChannel(chan)}
              className={`px-2.5 py-1 rounded-md text-[10px] font-mono font-medium transition shrink-0 cursor-pointer ${
                activeChannel === chan 
                  ? "bg-indigo-950/50 text-indigo-300 border border-indigo-900/45" 
                  : "text-gray-400 hover:text-white hover:bg-gray-900"
              }`}
            >
              {chan}
            </button>
          ))}
        </div>

        {/* Message stream */}
        <div ref={chatContainerRef} className="flex-1 overflow-y-auto p-4 space-y-3.5 bg-gray-950/20 max-h-[420px] xl:max-h-none h-[400px] xl:h-[450px]">
          {filteredMessages.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center text-center p-6 text-gray-600">
              <p className="text-[10px] font-mono">No hay mensajes en {activeChannel}</p>
            </div>
          ) : (
            <>
              {filteredMessages.map((msg) => {
                if (msg.isSystem) {
                  return (
                    <div key={msg.id} className="p-2.5 rounded-xl bg-gray-950/40 border border-gray-850/50 flex items-start gap-2.5">
                      <div className="w-5 h-5 rounded-md bg-indigo-950 flex items-center justify-center text-[10px] shrink-0 border border-indigo-900/30">
                        🤖
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="text-[10px] text-indigo-400 font-semibold font-mono flex items-center gap-1.5">
                          {msg.senderName}
                          <span className="text-[8px] text-gray-500 font-normal">
                            {new Date(msg.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                          </span>
                        </p>
                        <p className="text-[10px] text-gray-300 mt-1 leading-relaxed whitespace-pre-wrap">
                          {msg.text}
                        </p>
                      </div>
                    </div>
                  );
                }

                return (
                  <div key={msg.id} className="flex gap-2.5 items-start">
                    <img
                      src={msg.senderAvatarUrl || "https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?w=150"}
                      alt={msg.senderName}
                      className="w-7 h-7 rounded-md object-cover border border-gray-850 shrink-0"
                      referrerPolicy="no-referrer"
                    />
                    <div className="flex-1 min-w-0">
                      <div className="flex items-baseline gap-1.5">
                        <span className="text-[10px] font-bold text-white truncate">{msg.senderName}</span>
                        <span className="text-[8px] text-gray-500 font-mono">
                          {new Date(msg.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                        </span>
                      </div>
                      <p className="text-[11px] text-gray-300 mt-0.5 leading-relaxed break-words whitespace-pre-wrap">
                        {msg.text}
                      </p>
                    </div>
                  </div>
                );
              })}
            </>
          )}
        </div>

        {/* Input box */}
        <form onSubmit={handleSendSlackMessage} className="p-3 bg-gray-950 border-t border-gray-850">
          <div className="relative flex items-center">
            <input
              type="text"
              placeholder={`Enviar mensaje a ${activeChannel}...`}
              value={slackMessageText}
              onChange={(e) => setSlackMessageText(e.target.value)}
              className="w-full bg-gray-950 border border-gray-850 focus:border-indigo-500 text-xs text-white placeholder-gray-600 rounded-xl pl-3 pr-10 py-2.5 focus:outline-none font-sans"
            />
            <button
              type="submit"
              disabled={chatSending || !slackMessageText.trim()}
              className="absolute right-1.5 p-1.5 rounded-lg text-indigo-500 hover:text-indigo-400 hover:bg-indigo-950/50 disabled:opacity-40 disabled:hover:bg-transparent transition shrink-0 cursor-pointer"
            >
              <Send className="w-3.5 h-3.5" />
            </button>
          </div>
        </form>
      </div>
    );
  };

  // ==========================================
  // REAL-TIME ANALYTICS COMPUTATIONS
  // ==========================================
  const totalTasksCount = tasks.length;
  const todoTasksCount = tasks.filter(t => t.listId === config.trelloToDoListId).length;
  const inProgressTasksCount = tasks.filter(t => t.listId === config.trelloInProgressListId).length;
  const doneTasksCount = tasks.filter(t => t.listId === config.trelloDoneListId).length;
  const progressPercent = totalTasksCount === 0 ? 0 : Math.round((doneTasksCount / totalTasksCount) * 100);

  const unapprovedWorkers = workers.filter(w => !w.isApproved);
  const pendingPrTasks = tasks.filter(t => t.githubPrNumber && t.listId !== config.trelloDoneListId);
  const unassignedTodoTasks = tasks.filter(t => !t.assigneeId && t.listId === config.trelloToDoListId);
  const explicitlyBlockedTasks = tasks.filter(t => 
    t.title.toLowerCase().includes("bloqueado") || 
    t.title.toLowerCase().includes("blocked") || 
    t.description?.toLowerCase().includes("bloqueado") || 
    t.description?.toLowerCase().includes("blocked")
  );
  const attentionCount = unapprovedWorkers.length + pendingPrTasks.length + unassignedTodoTasks.length + explicitlyBlockedTasks.length;

  const detectedAlerts: Array<{ id: string; title: string; desc: string; severity: "high" | "medium" | "low"; date: string }> = [];
  if (!config.githubToken) {
    detectedAlerts.push({
      id: "alert-git",
      title: "API de GitHub Desconectada",
      desc: "No se ha configurado el Token de Acceso Personal en Ajustes. La automatización de ramas y Pull Requests está inactiva.",
      severity: "high",
      date: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })
    });
  }
  if (!config.trelloToken) {
    detectedAlerts.push({
      id: "alert-trello",
      title: "API de Trello Desconectada",
      desc: "Falta configurar la clave o el token de Trello. No se pueden sincronizar o crear tareas.",
      severity: "high",
      date: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })
    });
  }
  if (unapprovedWorkers.length > 0) {
    detectedAlerts.push({
      id: "alert-workers",
      title: "Colaboradores Pendientes",
      desc: `Hay ${unapprovedWorkers.length} desarrolladores esperando aprobación para comenzar a trabajar.`,
      severity: "medium",
      date: "Hace un momento"
    });
  }
  if (explicitlyBlockedTasks.length > 0) {
    detectedAlerts.push({
      id: "alert-blocked",
      title: "Tareas Bloqueadas Detectadas",
      desc: `Hay ${explicitlyBlockedTasks.length} tareas marcadas con bloqueos o impedimentos en el tablero.`,
      severity: "high",
      date: "Urgente"
    });
  }
  if (pendingPrTasks.length > 0) {
    detectedAlerts.push({
      id: "alert-prs",
      title: "Pull Requests en Espera de Fusión",
      desc: `Hay ${pendingPrTasks.length} tareas que tienen PR abierto de GitHub esperando aprobación del Project Leader.`,
      severity: "medium",
      date: "Hace unas horas"
    });
  }
  if (unassignedTodoTasks.length > 3) {
    detectedAlerts.push({
      id: "alert-unassigned",
      title: "Acumulación de Tareas Pendientes",
      desc: `Hay ${unassignedTodoTasks.length} tareas en 'Por Hacer' sin desarrollador asignado.`,
      severity: "low",
      date: "Sugerencia"
    });
  }
  if (detectedAlerts.length === 0) {
    detectedAlerts.push({
      id: "alert-ok",
      title: "Todos los Sistemas Operativos",
      desc: "No se han detectado anomalías ni bloqueos en el proyecto. Las integraciones de Git, Trello y Slack están funcionando con normalidad.",
      severity: "low",
      date: "Al día"
    });
  }

  const categories = [
    { id: "frontend", label: "🎨 Frontend UI", keywords: ["frontend", "vista", "pantalla", "css", "diseño", "botón", "interfaz", "componente", "dashboard"] },
    { id: "backend", label: "⚙️ Backend API", keywords: ["backend", "api", "ruta", "endpoint", "controlador", "express", "servidor", "server"] },
    { id: "database", label: "🗄️ Base de Datos", keywords: ["db", "database", "tabla", "sql", "mysql", "esquema", "migración", "entidad"] },
    { id: "auth", label: "🔐 Seguridad & Auth", keywords: ["auth", "login", "registro", "sesión", "contraseña", "token", "jwt", "seguridad"] },
    { id: "qa", label: "🧪 Pruebas & QA", keywords: ["test", "qa", "prueba", "cobertura", "jest", "cypress", "auditoría"] }
  ];

  const domainCoverage = categories.map(cat => {
    const catTasks = tasks.filter(t => 
      cat.keywords.some(kw => t.title.toLowerCase().includes(kw) || t.description?.toLowerCase().includes(kw))
    );
    const catTasksCount = catTasks.length;
    const catDoneCount = catTasks.filter(t => t.listId === config.trelloDoneListId).length;
    const catProgress = catTasksCount === 0 ? 100 : Math.round((catDoneCount / catTasksCount) * 100);
    return {
      label: cat.label,
      total: catTasksCount,
      done: catDoneCount,
      progress: catProgress
    };
  });

  const workloadData = workers.filter(w => w.isApproved).map(worker => {
    const workerTodo = tasks.filter(t => t.assigneeId === worker.id && t.listId === config.trelloToDoListId).length;
    const workerInProg = tasks.filter(t => t.assigneeId === worker.id && t.listId === config.trelloInProgressListId).length;
    const workerDone = tasks.filter(t => t.assigneeId === worker.id && t.listId === config.trelloDoneListId).length;
    const totalAssigned = workerTodo + workerInProg + workerDone;
    return {
      worker,
      todo: workerTodo,
      inProgress: workerInProg,
      done: workerDone,
      total: totalAssigned,
      burnoutRisk: workerInProg >= 3 ? "high" : (workerInProg === 2 ? "medium" : "low")
    };
  });

  const currentMonth = new Date().toLocaleString("es", { month: "long" });
  const milestones = [
    { title: "Sprint Planning Q3", date: `15 de ${currentMonth}`, type: "reunion", desc: "Planificación de objetivos principales y asignación en Trello." },
    { title: "Demo de Integraciones", date: `18 de ${currentMonth}`, type: "demo", desc: "Revisión de ramas automáticas creadas desde Trello." },
    { title: "Sprint Review & Retrospective", date: `24 de ${currentMonth}`, type: "review", desc: "Análisis de velocidad del equipo y cuellos de botella." },
    { title: "Deploy General a Producción", date: `28 de ${currentMonth}`, type: "deploy", desc: "Fusión de todas las ramas validadas y lanzamiento oficial." }
  ];

  return (
    <div className="space-y-6 font-sans p-4 pb-20 xl:pb-4">
      {/* Cuentas No Vinculadas Banner */}
      {!isFullyLinked && (
        <div className="bg-gradient-to-r from-amber-950/80 via-amber-900/40 to-orange-950/60 border border-amber-600/60 rounded-2xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-xl">
          <div className="flex items-start gap-3.5">
            <div className="p-3 bg-amber-500/20 text-amber-400 rounded-xl border border-amber-500/40 shrink-0 mt-0.5">
              <AlertTriangle className="w-5 h-5 animate-pulse" />
            </div>
            <div className="space-y-1">
              <div className="flex items-center gap-2 flex-wrap">
                <h3 className="text-sm font-bold text-white tracking-wide">
                  Por favor vincule sus cuentas para operar
                </h3>
                <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-amber-500/20 text-amber-300 border border-amber-500/30 font-bold uppercase">
                  Acción Requerida
                </span>
              </div>
              <p className="text-xs text-amber-200/90 leading-relaxed font-sans">
                {!isGitLinked && !isTrelloLinked
                  ? `Para comenzar a sincronizar tareas y repositorios en tiempo real, por favor vincule sus cuentas de ${gitPlatformName} y Trello en la pestaña de Ajustes.`
                  : !isGitLinked
                    ? `Falta vincular su cuenta de ${gitPlatformName} para sincronizar repositorios y Pull Requests.`
                    : `Falta vincular su tablero de Trello para sincronizar y gestionar las tarjetas de tareas.`}
              </p>
            </div>
          </div>
          <button
            onClick={() => {
              if (onNavigateToConfig) {
                onNavigateToConfig();
              } else {
                const configBtn = document.querySelector('[data-tab="config"]') as HTMLElement;
                if (configBtn) configBtn.click();
              }
            }}
            className="bg-amber-500 hover:bg-amber-400 text-gray-950 font-bold text-xs px-4.5 py-2.5 rounded-xl transition shadow-lg shadow-amber-500/20 flex items-center justify-center gap-2 cursor-pointer shrink-0 w-full sm:w-auto font-sans"
          >
            <Settings className="w-4 h-4" />
            <span>Vincular Cuentas en Ajustes</span>
          </button>
        </div>
      )}

      {/* Top compact workspace zone */}
      <div className="bg-gray-900 border border-gray-800 rounded-2xl p-3.5 sm:p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-4 min-h-[88px] h-auto overflow-hidden shadow-md">
        <div className="flex items-center gap-3 min-w-0 flex-1">
          <img 
            src={isGitLinked 
              ? (isGitLab ? `https://gitlab.com/${gitOwner}.png` : `https://github.com/${gitOwner}.png`)
              : `https://api.dicebear.com/7.x/bottts/svg?seed=${config.leaderName || 'leader'}`} 
            alt="Líder de Proyecto" 
            className="w-10 h-10 rounded-full border border-indigo-500/80 object-cover bg-gray-950 flex-shrink-0"
            referrerPolicy="no-referrer"
            onError={(e) => {
              e.currentTarget.src = `https://api.dicebear.com/7.x/bottts/svg?seed=${gitOwner || 'leader'}`;
            }}
          />
          <div className="flex flex-col min-w-0 flex-1">
            <h2 className="text-sm font-bold text-white tracking-tight truncate">
              {isGitLinked ? `@${gitOwner}` : (config.leaderName ? `@${config.leaderName.toLowerCase().replace(/\s+/g, '')}` : "@sin-vincular")}
            </h2>
            <div className="text-[10px] text-gray-400 flex flex-wrap items-center gap-x-2 gap-y-0.5 min-w-0">
              <span className="flex items-center gap-1 min-w-0">Repo: <strong className={isGitLinked ? "text-indigo-300 font-mono truncate max-w-[150px] sm:max-w-none" : "text-amber-400 font-mono italic"}>{isGitLinked ? (activeProject?.repository || `${gitOwner}/${gitRepo}`) : "Sin vincular"}</strong></span>
              <span className="text-gray-600 hidden sm:inline">•</span>
              <span className="flex items-center gap-1 min-w-0">Trello: <strong className={isTrelloLinked ? "text-indigo-300 font-mono truncate max-w-[120px] sm:max-w-none" : "text-amber-400 font-mono italic"}>{isTrelloLinked ? (activeProject?.trelloBoard || trelloBoard) : "Sin vincular"}</strong></span>
            </div>
          </div>
        </div>

        <button
          onClick={handleSyncTrello}
          disabled={syncing || !isTrelloLinked}
          className={`text-xs font-semibold px-3.5 py-2 rounded-xl flex items-center justify-center gap-2 transition duration-200 shadow-sm shrink-0 w-full sm:w-auto ${
            !isTrelloLinked
              ? "bg-gray-800 text-gray-400 cursor-not-allowed"
              : "bg-emerald-600 hover:bg-emerald-500 text-white cursor-pointer"
          }`}
        >
          <RefreshCw className={`w-3.5 h-3.5 ${syncing ? "animate-spin" : ""}`} />
          <span>{isTrelloLinked ? "Sincronizar Tablero" : "Tablero No Vinculado"}</span>
        </button>
      </div>

      {/* Command Center Tabs */}
      <div className="bg-gray-900 border border-gray-800/60 rounded-2xl p-2 flex flex-wrap gap-1 shadow-lg shadow-black/10">
        {[
          { id: "resumen", label: "Resumen Ejecutivo", icon: <Layout className="w-4 h-4 text-indigo-400" /> },
          { id: "alertas", label: `Alertas (${detectedAlerts.filter(a => a.id !== "alert-ok").length})`, icon: <AlertTriangle className="w-4 h-4 text-amber-400" /> },
          { id: "equipo", label: "Equipo y Carga", icon: <Users className="w-4 h-4 text-emerald-400" /> },
          { id: "actividad", label: "Actividad en Vivo", icon: <Activity className="w-4 h-4 text-blue-400" /> },
          { id: "metricas", label: "Métricas y Plan", icon: <PieChart className="w-4 h-4 text-pink-400" /> },
          { id: "slack", label: "Slack Chat", icon: <Slack className="w-4 h-4 text-[#4A154B]" /> },
          { id: "buzon", label: "Auditoría de Emails", icon: <Mail className="w-4 h-4 text-purple-400" /> }
        ].map(zone => {
          const isActive = leaderActiveZone === zone.id;
          return (
            <button
              key={zone.id}
              onClick={() => setLeaderActiveZone(zone.id as any)}
              className={`flex-1 min-w-[140px] py-2 px-3 rounded-xl text-xs font-semibold flex items-center justify-center gap-2 transition duration-150 border cursor-pointer ${
                isActive
                  ? "bg-indigo-600/90 border-indigo-500 text-white shadow-sm shadow-indigo-950/40"
                  : "bg-gray-950/20 border-gray-850 text-gray-400 hover:text-gray-200 hover:bg-gray-950/50"
              }`}
            >
              {zone.icon}
              <span className="font-sans">{zone.label}</span>
            </button>
          );
        })}
      </div>




      {/* Notifications banner */}
      {statusMessage && (
        <div className={`p-4 rounded-xl text-xs leading-relaxed flex items-start gap-3 border ${
          statusMessage.isError 
            ? "bg-red-950/30 text-red-400 border-red-900/50" 
            : "bg-emerald-950/30 text-emerald-400 border-emerald-900/50"
        }`}>
          {statusMessage.isError ? (
            <AlertCircle className="w-4 h-4 flex-shrink-0 text-red-400 mt-0.5" />
          ) : (
            <CheckCircle className="w-4 h-4 flex-shrink-0 text-emerald-400 mt-0.5" />
          )}
          <div className="whitespace-pre-wrap">{statusMessage.text}</div>
        </div>
      )}

      {/* Visual Project Carousel */}
      <div className="bg-gray-900/60 border border-gray-800 rounded-2xl p-6 space-y-4 shadow-xl shadow-black/10 relative overflow-hidden">
        {showCreateProject ? (
          <form onSubmit={handleCreateProjectSubmit} className="space-y-4">
            <div className="flex items-center justify-between border-b border-gray-800/60 pb-3">
              <span className="text-sm font-semibold text-white flex items-center gap-2">
                <Folder className="w-5 h-5 text-indigo-400" /> Registrar Nuevo Proyecto
              </span>
              <button
                type="button"
                onClick={() => setShowCreateProject(false)}
                className="text-xs text-gray-500 hover:text-gray-300 transition"
              >
                Cancelar
              </button>
            </div>

            {/* Real-time GitHub Repository Selector */}
            <div className="bg-gray-950/60 p-4 rounded-xl border border-gray-850/80 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-indigo-400 flex items-center gap-1.5">
                  <GitBranch className="w-4 h-4 text-indigo-400" />
                  Elegir de mi Repositorio GitHub (Tiempo Real)
                </span>
                <button
                  type="button"
                  onClick={fetchGithubRepos}
                  disabled={loadingRepos}
                  className="p-1 rounded bg-gray-900 border border-gray-800 hover:border-gray-700 text-gray-400 hover:text-white transition text-[10px] flex items-center gap-1 font-mono cursor-pointer"
                >
                  <RefreshCw className={`w-3 h-3 ${loadingRepos ? 'animate-spin' : ''}`} />
                  Actualizar
                </button>
              </div>

              {loadingRepos ? (
                <div className="flex items-center gap-2 py-2 justify-center text-xs text-gray-500 font-mono">
                  <RefreshCw className="w-3.5 h-3.5 animate-spin text-indigo-500" />
                  Buscando repositorios disponibles en tiempo real...
                </div>
              ) : reposError ? (
                <div className="text-[11px] text-amber-500 bg-amber-950/20 border border-amber-900/40 p-2.5 rounded-lg leading-relaxed">
                  ⚠️ {reposError}
                </div>
              ) : githubRepos.length === 0 ? (
                <div className="text-xs text-gray-500 text-center py-2">
                  No se encontraron repositorios o necesitas configurar credenciales en el panel de Ajustes.
                </div>
              ) : (
                <div className="space-y-1.5">
                  <label className="text-[9px] uppercase font-bold text-gray-500 tracking-wider">Repositorios Detectados en tu Cuenta ({githubRepos.length})</label>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-[140px] overflow-y-auto pr-1">
                    {githubRepos.map((repo) => (
                      <button
                        key={repo.full_name}
                        type="button"
                        onClick={() => {
                          const formattedName = repo.name
                            .split('-')
                            .map(word => word.charAt(0).toUpperCase() + word.slice(1))
                            .join(' ');
                          setNewProjName(formattedName);
                          setNewProjRepo(repo.full_name);
                          setNewProjDesc(repo.description || "");
                        }}
                        className={`text-left p-2 rounded-lg border text-xs transition flex flex-col gap-1 cursor-pointer ${
                          newProjRepo === repo.full_name
                            ? 'bg-indigo-950/30 border-indigo-500/50 text-white'
                            : 'bg-gray-900/60 border-gray-850 hover:border-gray-700 hover:bg-gray-900 text-gray-300'
                        }`}
                      >
                        <span className="font-semibold truncate block w-full">{repo.name}</span>
                        <span className="text-[10px] text-gray-500 font-mono truncate block w-full">{repo.full_name}</span>
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-1">
                <label className="text-[10px] uppercase font-bold text-gray-500 tracking-wider">Nombre del Proyecto</label>
                <input
                  type="text"
                  required
                  placeholder="Ej. Mobile Delivery App Core"
                  value={newProjName}
                  onChange={(e) => setNewProjName(e.target.value)}
                  className="w-full bg-gray-950 border border-gray-850 focus:border-indigo-500 rounded-xl p-2.5 text-xs text-white placeholder-gray-700 focus:outline-none"
                />
              </div>

              <div className="space-y-1">
                <label className="text-[10px] uppercase font-bold text-gray-500 tracking-wider">Tu Rol</label>
                <input
                  type="text"
                  placeholder="Ej. Líder de Proyecto / Líder Técnico"
                  value={newProjRole}
                  onChange={(e) => setNewProjRole(e.target.value)}
                  className="w-full bg-gray-950 border border-gray-850 focus:border-indigo-500 rounded-xl p-2.5 text-xs text-white placeholder-gray-700 focus:outline-none"
                />
              </div>

              <div className="space-y-1 md:col-span-2">
                <label className="text-[10px] uppercase font-bold text-gray-500 tracking-wider">Descripción Breve</label>
                <textarea
                  placeholder="Módulo central de logística móvil, tracking satelital en tiempo real..."
                  value={newProjDesc}
                  onChange={(e) => setNewProjDesc(e.target.value)}
                  rows={2}
                  className="w-full bg-gray-950 border border-gray-850 focus:border-indigo-500 rounded-xl p-2.5 text-xs text-white placeholder-gray-700 focus:outline-none resize-none font-sans"
                />
              </div>

              <div className="space-y-1">
                <label className="text-[10px] uppercase font-bold text-gray-500 tracking-wider">Repositorio de GitHub</label>
                <input
                  type="text"
                  placeholder="Ej. empresa-core/mobile-delivery"
                  value={newProjRepo}
                  onChange={(e) => setNewProjRepo(e.target.value)}
                  className="w-full bg-gray-950 border border-gray-850 focus:border-indigo-500 rounded-xl p-2.5 text-xs text-white placeholder-gray-700 focus:outline-none"
                />
              </div>

              <div className="space-y-1">
                <label className="text-[10px] uppercase font-bold text-gray-500 tracking-wider">ID Tablero Trello</label>
                <input
                  type="text"
                  placeholder="Ej. board-delivery-994"
                  value={newProjTrello}
                  onChange={(e) => setNewProjTrello(e.target.value)}
                  className="w-full bg-gray-950 border border-gray-850 focus:border-indigo-500 rounded-xl p-2.5 text-xs text-white placeholder-gray-700 focus:outline-none"
                />
              </div>

              <div className="space-y-1 md:col-span-2">
                <label className="text-[10px] uppercase font-bold text-gray-500 tracking-wider">Stack Tecnológico (Separado por comas)</label>
                <input
                  type="text"
                  placeholder="Ej. React, TypeScript, FastAPI, PostgreSQL"
                  value={newProjTech}
                  onChange={(e) => setNewProjTech(e.target.value)}
                  className="w-full bg-gray-950 border border-gray-850 focus:border-indigo-500 rounded-xl p-2.5 text-xs text-white placeholder-gray-700 focus:outline-none"
                />
              </div>
            </div>

            <div className="flex justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => setShowCreateProject(false)}
                className="px-4 py-2 bg-gray-950 border border-gray-850 hover:border-gray-800 text-gray-400 hover:text-white rounded-xl text-xs font-semibold transition cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                className="px-4 py-2 bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl text-xs font-semibold shadow-md shadow-indigo-600/15 transition cursor-pointer ml-1"
              >
                Registrar Proyecto
              </button>
            </div>
          </form>
        ) : assignedProjects.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-10 text-center space-y-4">
            <div className="p-4 bg-gray-950 rounded-full border border-gray-850/60 text-amber-500">
              <Folder className="w-8 h-8" />
            </div>
            <div className="space-y-1.5">
              <h4 className="text-sm font-semibold text-white">No hay proyectos vinculados</h4>
              <p className="text-xs text-gray-400 max-w-md leading-relaxed">
                {!isGitLinked
                  ? `Por favor vincule sus cuentas de ${gitPlatformName} y Trello en los Ajustes del Líder para visualizar y operar en sus proyectos asignados.`
                  : "No tienes ningún proyecto activo registrado. Registra uno nuevo utilizando el botón inferior."}
              </p>
            </div>
            {!isGitLinked ? (
              <button
                onClick={() => {
                  if (onNavigateToConfig) {
                    onNavigateToConfig();
                  } else {
                    const configBtn = document.querySelector('[data-tab="config"]') as HTMLElement;
                    if (configBtn) configBtn.click();
                  }
                }}
                className="px-4 py-2.5 bg-indigo-600 hover:bg-indigo-500 text-white font-semibold rounded-xl text-xs transition shadow-md shadow-indigo-600/20 cursor-pointer flex items-center gap-2"
              >
                <Settings className="w-4 h-4" />
                Vincular Cuentas en Ajustes del Líder
              </button>
            ) : (
              <button
                onClick={() => setShowCreateProject(true)}
                className="px-4 py-2 bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl text-xs font-semibold transition shadow-md shadow-indigo-600/15 cursor-pointer"
              >
                Registrar Mi Primer Proyecto
              </button>
            )}
          </div>
        ) : (
          <>
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-gray-850/45">
              <div className="flex flex-wrap items-center gap-2 sm:gap-3">
                <div className="flex items-center gap-2">
                  <Folder className="w-5 h-5 text-indigo-400" />
                  <h3 className="text-xs sm:text-sm font-semibold text-white whitespace-nowrap">Mis Proyectos Asignados ({assignedProjects.length})</h3>
                </div>
                <button
                  onClick={() => setShowCreateProject(true)}
                  className="text-[10px] font-bold text-indigo-400 hover:text-indigo-300 transition flex items-center gap-1 cursor-pointer bg-indigo-950/40 hover:bg-indigo-950/60 border border-indigo-900/40 px-2.5 py-1.5 rounded-lg uppercase tracking-[0.5px] font-mono ml-4"
                >
                  + Registrar Proyecto
                </button>
              </div>
              <div className="flex items-center gap-1.5 self-end sm:self-auto flex-shrink-0">
                <button
                  onClick={() => setCurrentProjectIndex((prev) => (prev === 0 ? assignedProjects.length - 1 : prev - 1))}
                  className="p-1.5 rounded-lg bg-gray-950 border border-gray-800 hover:border-gray-700 text-gray-400 hover:text-white transition cursor-pointer flex-shrink-0"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <div className="flex items-center gap-1 text-xs text-gray-400 font-mono font-semibold select-none px-2 whitespace-nowrap bg-gray-950/80 border border-gray-850/60 py-1 rounded-lg flex-shrink-0">
                  <span className="text-white">{currentProjectIndex + 1}</span>
                  <span className="text-gray-600">/</span>
                  <span className="text-gray-400">{assignedProjects.length}</span>
                </div>
                <button
                  onClick={() => setCurrentProjectIndex((prev) => (prev === assignedProjects.length - 1 ? 0 : prev + 1))}
                  className="p-1.5 rounded-lg bg-gray-950 border border-gray-800 hover:border-gray-700 text-gray-400 hover:text-white transition cursor-pointer flex-shrink-0"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Carousel Slide */}
            <AnimatePresence mode="wait">
              <motion.div
                key={currentProjectIndex}
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.25, ease: "easeInOut" }}
                className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-center"
              >
                {/* Main Card */}
                <div className="lg:col-span-8 space-y-4">
                  <div className="space-y-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className={`text-[9px] font-bold px-2.5 py-0.5 rounded-full uppercase tracking-wider font-mono border ${
                        assignedProjects[currentProjectIndex].isActive
                          ? "bg-emerald-950/80 text-emerald-400 border-emerald-900/60"
                          : "bg-amber-950/80 text-amber-400 border-amber-900/60"
                      }`}>
                        {assignedProjects[currentProjectIndex].status}
                      </span>
                      <span className="text-[9px] font-bold px-2.5 py-0.5 rounded-full bg-indigo-950/80 text-indigo-300 border border-indigo-900/60 font-mono uppercase">
                        {assignedProjects[currentProjectIndex].role}
                      </span>
                    </div>
                    <h4 className="text-base font-bold text-white tracking-tight">{assignedProjects[currentProjectIndex].name}</h4>
                    <p className="text-xs text-gray-400 leading-relaxed max-w-3xl">
                      {assignedProjects[currentProjectIndex].description}
                    </p>
                  </div>

                  {/* Quick Metrics */}
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-1">
                    <div className="bg-gray-950/60 border border-gray-850/50 p-2.5 rounded-xl space-y-0.5">
                      <span className="text-[9px] text-gray-500 uppercase tracking-wider font-bold">Tareas Totales</span>
                      <span className="text-xs font-bold text-white font-mono block">{assignedProjects[currentProjectIndex].tasksCount}</span>
                    </div>
                    <div className="bg-gray-950/60 border border-gray-850/50 p-2.5 rounded-xl space-y-0.5">
                      <span className="text-[9px] text-gray-500 uppercase tracking-wider font-bold">Desarrolladores</span>
                      <span className="text-xs font-bold text-white font-mono block">{assignedProjects[currentProjectIndex].workersCount}</span>
                    </div>
                    <div className="bg-gray-950/60 border border-gray-850/50 p-2.5 rounded-xl space-y-0.5">
                      <span className="text-[9px] text-gray-500 uppercase tracking-wider font-bold">Repositorio</span>
                      <span className="text-[11px] font-semibold text-indigo-450 font-mono block truncate" title={assignedProjects[currentProjectIndex].repository}>
                        {assignedProjects[currentProjectIndex].repository.split("/")[1] || assignedProjects[currentProjectIndex].repository}
                      </span>
                    </div>
                    <div className="bg-gray-950/60 border border-gray-850/50 p-2.5 rounded-xl space-y-0.5">
                      <span className="text-[9px] text-gray-500 uppercase tracking-wider font-bold">Tablero Trello</span>
                      <span className="text-[11px] font-semibold text-indigo-455 font-mono block truncate" title={assignedProjects[currentProjectIndex].trelloBoard}>
                        {assignedProjects[currentProjectIndex].trelloBoard}
                      </span>
                    </div>
                  </div>

                  {/* Tech Stack Tags */}
                  <div className="flex flex-wrap items-center gap-1.5 pt-1">
                    <span className="text-[10px] text-gray-500 font-medium flex items-center gap-1 mr-1">
                      <Code className="w-3.5 h-3.5" /> Stack:
                    </span>
                    {assignedProjects[currentProjectIndex].techStack.map((tech) => (
                      <span key={tech} className="bg-gray-950 border border-gray-850 text-gray-400 text-[10px] px-2 py-0.5 rounded">
                        {tech}
                      </span>
                    ))}
                  </div>
                </div>

                {/* Project Progress Gauge & Action */}
                <div className="lg:col-span-4 bg-gray-950/50 border border-gray-850 p-4.5 rounded-2xl flex flex-col justify-between h-full gap-4 relative">
                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold text-gray-400 font-sans">Progreso General</span>
                      <span className="text-xs font-bold text-indigo-400 font-mono">
                        {assignedProjects[currentProjectIndex].progress}%
                      </span>
                    </div>
                    <div className="w-full bg-gray-950 rounded-full h-1.5 overflow-hidden border border-gray-850/60">
                      <div
                        className="bg-indigo-500 h-full rounded-full transition-all duration-500"
                        style={{ width: `${assignedProjects[currentProjectIndex].progress}%` }}
                      ></div>
                    </div>
                  </div>

                  <div className="space-y-2 pt-1">
                    <span className="text-[10px] text-gray-500 flex items-center gap-1.5">
                      <Calendar className="w-3 h-3 text-gray-600" /> Sprint Activo: <strong className="text-gray-300 font-medium font-mono">Q3-2026</strong>
                    </span>
                    {assignedProjects[currentProjectIndex].isActive ? (
                      <div className="space-y-2">
                        <div className="text-[10px] text-emerald-400 bg-emerald-950/30 border border-emerald-900/40 p-2 rounded-lg leading-snug">
                          ✓ Sincronizado en tiempo real con este espacio de trabajo.
                        </div>
                        <button
                          disabled
                          className="w-full py-1.5 bg-emerald-950/40 text-emerald-400 border border-emerald-900/40 rounded-lg text-[11px] font-semibold flex items-center justify-center gap-1 cursor-not-allowed select-none"
                        >
                          ✓ Proyecto Activo
                        </button>
                      </div>
                    ) : (
                      <div className="space-y-2">
                        <div className="text-[10px] text-amber-400 bg-amber-950/30 border border-amber-900/40 p-2 rounded-lg leading-snug">
                          ℹ️ Proyecto inactivo. Establécelo como activo para ver y gestionar su tablero.
                        </div>
                        <div className="flex gap-2">
                          <button
                            onClick={() => setActiveProjectId(assignedProjects[currentProjectIndex].id)}
                            className="flex-1 py-1.5 bg-indigo-600 hover:bg-indigo-500 text-white rounded-lg text-[11px] font-semibold flex items-center justify-center gap-1 transition duration-150 cursor-pointer shadow-sm shadow-indigo-950/30"
                          >
                            Establecer como Activo
                          </button>
                          {assignedProjects[currentProjectIndex].id !== "proj-1" && (
                            <button
                              onClick={() => handleDeleteProject(assignedProjects[currentProjectIndex].id)}
                              className="px-2.5 py-1.5 bg-red-950/20 hover:bg-red-950/45 text-red-400 hover:text-red-300 border border-red-900/40 rounded-lg text-[11px] font-semibold transition duration-150 cursor-pointer"
                              title="Eliminar Proyecto"
                            >
                              Eliminar
                            </button>
                          )}
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              </motion.div>
            </AnimatePresence>

            {/* Carousel Page Dots */}
            <div className="flex items-center justify-center gap-1.5 pt-1">
              {assignedProjects.map((_, idx) => (
                <button
                  key={idx}
                  onClick={() => setCurrentProjectIndex(idx)}
                  className={`w-1.5 h-1.5 rounded-full transition-all cursor-pointer ${
                    currentProjectIndex === idx ? "bg-indigo-500 w-3" : "bg-gray-850 hover:bg-gray-850"
                  }`}
                ></button>
              ))}
            </div>
          </>
        )}
      </div>

      {/* Layout Grid containing Kanban boards and Slack Chat Sidebar */}
      <div className="flex flex-col xl:flex-row gap-6 items-start">
        {/* Main Kanban Content */}
        <div className="flex-1 w-full space-y-6">
          <AnimatePresence mode="wait">
            <motion.div
              key={`${activeProjectId}-${leaderActiveZone}`}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              transition={{ duration: 0.2, ease: "easeInOut" }}
              className="space-y-6"
            >
              {leaderActiveZone === "resumen" && (
                <LeaderSummaryZone
                  tasks={tasks}
                  workers={workers}
                  config={config}
                  todoTasks={todoTasks}
                  inProgressTasks={inProgressTasks}
                  doneTasks={doneTasks}
                  attentionCount={attentionCount}
                  unapprovedWorkers={unapprovedWorkers}
                  explicitlyBlockedTasks={explicitlyBlockedTasks}
                  pendingPrTasks={pendingPrTasks}
                  unassignedTodoTasks={unassignedTodoTasks}
                  totalTasksCount={totalTasksCount}
                  doneTasksCount={doneTasksCount}
                  inProgressTasksCount={inProgressTasksCount}
                  aiPredictions={aiPredictions}
                  dailyObjectives={dailyObjectives}
                  onToggleObjective={handleToggleObjective}
                  setLeaderActiveZone={setLeaderActiveZone}
                  messages={messages}
                  taskSearchQuery={taskSearchQuery}
                  setTaskSearchQuery={setTaskSearchQuery}
                  showCreateTask={showCreateTask}
                  setShowCreateTask={setShowCreateTask}
                  handleCreateTaskSubmit={handleCreateTaskSubmit}
                  newTaskTitle={newTaskTitle}
                  setNewTaskTitle={setNewTaskTitle}
                  newTaskDesc={newTaskDesc}
                  setNewTaskDesc={setNewTaskDesc}
                  selectedTaskForAssign={selectedTaskForAssign}
                  setSelectedTaskForAssign={setSelectedTaskForAssign}
                  assigneeId={assigneeId}
                  setAssigneeId={setAssigneeId}
                  handleAssignTask={handleAssignTask}
                  processingId={processingId}
                  handleCreatePR={handleCreatePR}
                  isGitLab={isGitLab}
                  gitOwner={gitOwner}
                  gitRepo={gitRepo}
                />
              )}

              {leaderActiveZone === "alertas" && (
                <LeaderAlertsZone
                  tasks={tasks}
                  workers={workers}
                  config={config}
                  detectedAlerts={detectedAlerts}
                  unapprovedWorkers={unapprovedWorkers}
                  unassignedTodoTasks={unassignedTodoTasks}
                  pendingPrTasks={pendingPrTasks}
                  explicitlyBlockedTasks={explicitlyBlockedTasks}
                  handleApproveWorker={handleApproveWorker}
                  setSelectedTaskForAssign={setSelectedTaskForAssign}
                  setAssigneeId={setAssigneeId}
                  isGitLab={isGitLab}
                  gitOwner={gitOwner}
                  gitRepo={gitRepo}
                />
              )}

              {leaderActiveZone === "equipo" && (
                <LeaderTeamZone
                  tasks={tasks}
                  workers={workers}
                  config={config}
                  workloadData={workloadData}
                  handleApproveWorker={handleApproveWorker}
                  inviteName={inviteName}
                  setInviteName={setInviteName}
                  inviteGithubUsername={inviteGithubUsername}
                  setInviteGithubUsername={setInviteGithubUsername}
                  inviteEmail={inviteEmail}
                  setInviteEmail={setInviteEmail}
                  inviting={inviting}
                  handleInviteSubmit={handleInviteSubmit}
                />
              )}

              {leaderActiveZone === "actividad" && (
                <LeaderActivityZone
                  logs={logs}
                  messages={messages}
                  logSearchQuery={logSearchQuery}
                  setLogSearchQuery={setLogSearchQuery}
                />
              )}

              {leaderActiveZone === "metricas" && (
                <LeaderMetricsZone
                  progressPercent={progressPercent}
                  totalTasksCount={totalTasksCount}
                  doneTasksCount={doneTasksCount}
                  todoTasksCount={todoTasksCount}
                  inProgressTasksCount={inProgressTasksCount}
                  domainCoverage={domainCoverage}
                  milestones={milestones}
                  loadingAiReport={loadingAiReport}
                  aiReport={aiReport}
                  fetchLeaderAiAssist={fetchLeaderAiAssist}
                />
              )}

              {leaderActiveZone === "slack" && (
                <SlackChat
                  currentUser={{
                    name: config.leaderName || "Líder de Proyecto",
                    avatarUrl: config.leaderAvatarUrl
                  }}
                  onOpenSettings={onNavigateToConfig}
                />
              )}

              {leaderActiveZone === "buzon" && (
                <div className="bg-gray-900 border border-gray-800 rounded-2xl p-6 space-y-6 shadow-xl relative overflow-hidden">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-gray-850/60 pb-4">
                    <div className="space-y-1">
                      <span className="text-[10px] font-bold text-purple-400 uppercase tracking-widest flex items-center gap-1.5 font-mono">
                        <Mail className="w-3.5 h-3.5" /> Buzón Virtual de Auditoría
                      </span>
                      <h4 className="text-sm font-semibold text-white">Auditoría en Tiempo Real de Correos Despachados</h4>
                      <p className="text-[11px] text-gray-450 leading-relaxed max-w-2xl font-sans">
                        Inspecciona el diseño HTML, texto plano y destinatarios de los correos automáticos enviados por el servidor (bienvenida, invitaciones, aprobaciones o recuperación de contraseña).
                      </p>
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        onClick={fetchOutboxEmails}
                        disabled={loadingEmails}
                        className="px-3 py-1.5 rounded-lg bg-gray-950 border border-gray-800 hover:border-gray-700 text-gray-300 hover:text-white transition font-semibold text-xs flex items-center gap-1.5 cursor-pointer font-sans"
                      >
                        <RefreshCw className={`w-3.5 h-3.5 ${loadingEmails ? "animate-spin" : ""}`} />
                        Actualizar Buzón
                      </button>
                    </div>
                  </div>

                  {/* Main content grid */}
                  <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 min-h-[450px]">
                    {/* Left List of Emails */}
                    <div className="lg:col-span-4 border border-gray-850 bg-gray-950/20 rounded-xl overflow-hidden flex flex-col h-[450px]">
                      {/* Search bar inside list */}
                      <div className="p-3 bg-gray-950/60 border-b border-gray-850/60 relative">
                        <Search className="absolute left-6 top-5 w-3.5 h-3.5 text-gray-500" />
                        <input
                          type="text"
                          placeholder="Filtrar por destinatario..."
                          value={emailSearchQuery}
                          onChange={(e) => setEmailSearchQuery(e.target.value)}
                          className="w-full bg-gray-950 border border-gray-850 focus:border-indigo-500 text-xs text-white placeholder-gray-650 rounded-xl pl-9 pr-4 py-2 focus:outline-none font-sans"
                        />
                      </div>

                      {/* List content */}
                      <div className="flex-1 overflow-y-auto p-2 space-y-1">
                        {loadingEmails ? (
                          <div className="flex flex-col items-center justify-center h-full text-xs text-gray-500 font-mono gap-2">
                            <RefreshCw className="w-4 h-4 animate-spin text-purple-400" />
                            Cargando correos...
                          </div>
                        ) : outboxEmails.filter(e => 
                          e.to.toLowerCase().includes(emailSearchQuery.toLowerCase()) || 
                          e.subject.toLowerCase().includes(emailSearchQuery.toLowerCase())
                        ).length === 0 ? (
                          <div className="flex flex-col items-center justify-center h-full text-center p-4">
                            <span className="text-gray-600 text-lg mb-2">✉</span>
                            <p className="text-xs text-gray-500 italic font-sans">No hay correos en este momento.</p>
                          </div>
                        ) : (
                          outboxEmails
                            .filter(e => 
                              e.to.toLowerCase().includes(emailSearchQuery.toLowerCase()) || 
                              e.subject.toLowerCase().includes(emailSearchQuery.toLowerCase())
                            )
                            .map((email) => {
                              const isSelected = selectedEmail?.id === email.id;
                              return (
                                <button
                                  key={email.id}
                                  onClick={() => setSelectedEmail(email)}
                                  className={`w-full text-left p-3 rounded-lg border text-xs transition flex flex-col gap-1.5 cursor-pointer ${
                                    isSelected
                                      ? "bg-purple-950/20 border-purple-900/60 text-white"
                                      : "bg-transparent border-transparent hover:bg-gray-950/40 text-gray-350"
                                  }`}
                                >
                                  <div className="flex justify-between items-start gap-2">
                                    <span className="font-semibold truncate text-white">{email.to}</span>
                                    <span className="text-[9px] text-gray-500 font-mono flex-shrink-0">
                                      {new Date(email.sentAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                                    </span>
                                  </div>
                                  <div className="text-[11px] font-medium text-gray-300 truncate">{email.subject}</div>
                                </button>
                              );
                            })
                        )}
                      </div>
                    </div>

                    {/* Right Details Pane */}
                    <div className="lg:col-span-8 border border-gray-850 bg-gray-950/40 rounded-xl overflow-hidden flex flex-col h-[450px]">
                      {selectedEmail ? (
                        <div className="flex flex-col h-full">
                          {/* Email Header */}
                          <div className="p-4 bg-gray-950/70 border-b border-gray-850/60 space-y-2 flex-shrink-0">
                            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                              <span className="text-gray-400">Destinatario: <strong className="text-white font-mono">{selectedEmail.to}</strong></span>
                              <span className="text-gray-500 font-mono">
                                {new Date(selectedEmail.sentAt).toLocaleString()}
                              </span>
                            </div>
                            <h3 className="text-sm font-bold text-white tracking-tight">{selectedEmail.subject}</h3>
                            
                            {/* View mode buttons */}
                            <div className="flex border-t border-gray-850/60 pt-2 gap-2">
                              <button
                                onClick={() => setEmailViewMode("html")}
                                className={`px-2.5 py-1 rounded text-[10px] font-bold uppercase transition ${
                                  emailViewMode === "html"
                                    ? "bg-purple-950 text-purple-400 border border-purple-900/50"
                                    : "bg-transparent text-gray-500 hover:text-gray-300"
                                }`}
                              >
                                Vista HTML (Render)
                              </button>
                              <button
                                onClick={() => setEmailViewMode("text")}
                                className={`px-2.5 py-1 rounded text-[10px] font-bold uppercase transition ${
                                  emailViewMode === "text"
                                    ? "bg-purple-950 text-purple-400 border border-purple-900/50"
                                    : "bg-transparent text-gray-500 hover:text-gray-300"
                                }`}
                              >
                                Texto Plano (Audit)
                              </button>
                            </div>
                          </div>

                          {/* Email Content Frame */}
                          <div className="flex-1 p-4 overflow-y-auto bg-gray-950/20">
                            {emailViewMode === "html" ? (
                              <div className="rounded-xl border border-gray-800 bg-white p-6 max-w-2xl mx-auto overflow-hidden shadow-lg text-gray-800">
                                <div dangerouslySetInnerHTML={{ __html: selectedEmail.html }} />
                              </div>
                            ) : (
                              <pre className="font-mono text-xs text-gray-300 bg-gray-950 p-4 rounded-xl border border-gray-850 leading-relaxed whitespace-pre-wrap max-w-full overflow-x-auto">
                                {selectedEmail.text}
                              </pre>
                            )}
                          </div>
                        </div>
                      ) : (
                        <div className="flex flex-col items-center justify-center h-full text-center space-y-3">
                          <div className="p-3 bg-gray-950 border border-gray-850 rounded-full text-gray-600">
                            <Mail className="w-6 h-6" />
                          </div>
                          <p className="text-xs text-gray-500 italic">Selecciona un correo de la lista de auditoría para ver su contenido.</p>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              )}
            </motion.div>
          </AnimatePresence>
        </div>

        {/* Sidebar Slack Chat - Only visible on desktop (xl:flex) */}
        <div className="hidden xl:flex flex-col w-80 bg-gray-900 border border-gray-800 rounded-2xl shrink-0 sticky top-20 shadow-xl overflow-hidden">
          {renderSlackChat()}
        </div>
      </div>

      {/* Mobile Chat Overlay / Drawer */}
      <AnimatePresence>
        {isMobileChatOpen && (
          <div className="fixed inset-0 z-50 flex justify-end xl:hidden">
            {/* Backdrop */}
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setIsMobileChatOpen(false)}
              className="absolute inset-0 bg-black/60 backdrop-blur-xs"
            />
            {/* Drawer Content */}
            <motion.div
              initial={{ x: "100%" }}
              animate={{ x: 0 }}
              exit={{ x: "100%" }}
              transition={{ type: "spring", damping: 25, stiffness: 200 }}
              className="relative w-full max-w-md h-full bg-gray-950 flex flex-col shadow-2xl z-10"
            >
              {renderSlackChat()}
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Floating mobile button for Slack Chat */}
      <div className="xl:hidden fixed bottom-4 right-4 z-40">
        <button
          onClick={() => setIsMobileChatOpen(true)}
          className="flex items-center gap-2 bg-emerald-600 hover:bg-emerald-500 text-white font-semibold px-3.5 py-2.5 sm:px-4.5 sm:py-3 rounded-full shadow-xl shadow-emerald-950/60 hover:shadow-emerald-950/80 transition duration-200 cursor-pointer relative border border-emerald-500/40"
        >
          <div className="relative flex items-center justify-center">
            <MessageSquare className="w-4.5 h-4.5 text-white" />
            {hasUnread && (
              <span className="absolute -top-1.5 -right-1.5 flex h-2.5 w-2.5">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-red-400 opacity-75"></span>
                <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-red-500"></span>
              </span>
            )}
          </div>
          <span className="text-xs font-mono font-bold uppercase tracking-wider hidden sm:inline">
            {config.leaderSlackUsername ? `Chat de Slack (${filteredMessages.length})` : "Chat de Slack"}
          </span>
          <span className="text-[11px] font-mono font-bold uppercase tracking-wider sm:hidden">
            Slack {filteredMessages.length > 0 ? `(${filteredMessages.length})` : ""}
          </span>
        </button>
      </div>
    </div>
  );
}
