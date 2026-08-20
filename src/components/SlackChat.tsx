import React, { useState, useEffect, useRef } from "react";
import { io, Socket } from "socket.io-client";
import {
  Slack,
  Hash,
  Lock,
  Send,
  Users,
  MessageSquare,
  Smile,
  RefreshCw,
  Search,
  MoreVertical,
  Edit2,
  Trash2,
  CornerDownRight,
  CheckCircle2,
  AlertCircle,
  X,
  Bot,
  Circle,
  ChevronDown,
  Info
} from "lucide-react";
import { SlackChannel, SlackUser, SlackMessage, SlackIntegrationStatus } from "../types";
import { apiFetch } from "../lib/apiClient";

interface SlackChatProps {
  currentUser?: { name: string; avatarUrl?: string; role?: string };
  onOpenSettings?: () => void;
}

export const SlackChat: React.FC<SlackChatProps> = ({ currentUser, onOpenSettings }) => {
  const [socket, setSocket] = useState<Socket | null>(null);
  const [connected, setConnected] = useState(false);
  const [slackStatus, setSlackStatus] = useState<SlackIntegrationStatus>({
    isConnected: false,
    botConnected: false,
    socketModeConnected: false,
  });

  const [channels, setChannels] = useState<SlackChannel[]>([]);
  const [users, setUsers] = useState<SlackUser[]>([]);
  const [activeChannel, setActiveChannel] = useState<SlackChannel | null>(null);
  const [messages, setMessages] = useState<SlackMessage[]>([]);
  const [loadingMessages, setLoadingMessages] = useState(false);
  const [nextCursor, setNextCursor] = useState<string | undefined>(undefined);
  const [hasMoreMessages, setHasMoreMessages] = useState(false);

  const [inputText, setInputText] = useState("");
  const [activeThreadMessage, setActiveThreadMessage] = useState<SlackMessage | null>(null);
  const [threadMessages, setThreadMessages] = useState<SlackMessage[]>([]);
  const [threadInputText, setThreadInputText] = useState("");
  const [loadingThread, setLoadingThread] = useState(false);

  const [typingUsers, setTypingUsers] = useState<Set<string>>(new Set());
  const typingTimeoutRef = useRef<Record<string, NodeJS.Timeout>>({});

  const [editingMsgId, setEditingMsgId] = useState<string | null>(null);
  const [editingText, setEditingText] = useState("");

  const [channelSearch, setChannelSearch] = useState("");
  const [activeTab, setActiveTab] = useState<"channels" | "users">("channels");

  const [showEmojiPickerForMsg, setShowEmojiPickerForMsg] = useState<string | null>(null);
  const [showConnectModal, setShowConnectModal] = useState(false);

  const messagesEndRef = useRef<HTMLDivElement>(null);

  // Quick reactions
  const COMMON_EMOJIS = ["👍", "❤️", "🎉", "🔥", "🚀", "👀", "✅", "🙌"];

  // Fetch initial status & lists
  const fetchStatusAndChannels = async () => {
    try {
      const statusRes = await apiFetch("/api/slack/status");
      const statusData = await statusRes.json();
      if (statusData.success && statusData.status) {
        setSlackStatus(statusData.status);
      }

      const channelsRes = await apiFetch("/api/slack/channels");
      const channelsData = await channelsRes.json();
      if (channelsData.success && Array.isArray(channelsData.channels)) {
        setChannels(channelsData.channels);
        if (channelsData.channels.length > 0 && !activeChannel) {
          setActiveChannel(channelsData.channels[0]);
        }
      }

      const usersRes = await apiFetch("/api/slack/users");
      const usersData = await usersRes.json();
      if (usersData.success && Array.isArray(usersData.users)) {
        setUsers(usersData.users);
      }
    } catch (e) {
      console.error("Error loading Slack initial data:", e);
    }
  };

  useEffect(() => {
    fetchStatusAndChannels();
  }, []);

  // Initialize Socket.io connection for real-time events
  useEffect(() => {
    const newSocket = io(window.location.origin, {
      reconnectionAttempts: 10,
      reconnectionDelay: 2000,
    });

    newSocket.on("connect", () => {
      setConnected(true);
    });

    newSocket.on("disconnect", () => {
      setConnected(false);
    });

    // Real-time Slack events
    newSocket.on("slack:message_received", (msg: SlackMessage) => {
      if (activeChannel && msg.channelId === activeChannel.id) {
        if (msg.threadTs && activeThreadMessage && activeThreadMessage.ts === msg.threadTs) {
          setThreadMessages((prev) => [...prev.filter((m) => m.ts !== msg.ts), msg]);
        } else if (!msg.threadTs) {
          setMessages((prev) => [...prev.filter((m) => m.ts !== msg.ts), msg]);
        }
      }
    });

    newSocket.on("slack:message_edited", (msg: SlackMessage) => {
      setMessages((prev) => prev.map((m) => (m.ts === msg.ts ? msg : m)));
      if (activeThreadMessage && msg.threadTs === activeThreadMessage.ts) {
        setThreadMessages((prev) => prev.map((m) => (m.ts === msg.ts ? msg : m)));
      }
    });

    newSocket.on("slack:message_deleted", ({ ts }: { ts: string }) => {
      setMessages((prev) => prev.filter((m) => m.ts !== ts));
      setThreadMessages((prev) => prev.filter((m) => m.ts !== ts));
    });

    newSocket.on("slack:user_typing", ({ username, channelId }: { username: string; channelId: string }) => {
      if (activeChannel && channelId === activeChannel.id) {
        setTypingUsers((prev) => new Set(prev).add(username));

        if (typingTimeoutRef.current[username]) {
          clearTimeout(typingTimeoutRef.current[username]);
        }

        typingTimeoutRef.current[username] = setTimeout(() => {
          setTypingUsers((prev) => {
            const next = new Set(prev);
            next.delete(username);
            return next;
          });
        }, 3000);
      }
    });

    newSocket.on("slack:reaction_added", ({ ts, emoji, userId }: any) => {
      const updateReactions = (m: SlackMessage): SlackMessage => {
        if (m.ts !== ts) return m;
        const reactions = [...(m.reactions || [])];
        const existing = reactions.find((r) => r.emoji === emoji);
        if (existing) {
          if (!existing.users.includes(userId)) {
            existing.users.push(userId);
            existing.count += 1;
          }
        } else {
          reactions.push({ emoji, count: 1, users: [userId] });
        }
        return { ...m, reactions };
      };

      setMessages((prev) => prev.map(updateReactions));
      setThreadMessages((prev) => prev.map(updateReactions));
    });

    newSocket.on("slack:reaction_removed", ({ ts, emoji, userId }: any) => {
      const removeReactions = (m: SlackMessage): SlackMessage => {
        if (m.ts !== ts) return m;
        let reactions = [...(m.reactions || [])];
        const existing = reactions.find((r) => r.emoji === emoji);
        if (existing) {
          existing.users = existing.users.filter((u) => u !== userId);
          existing.count -= 1;
          if (existing.count <= 0) {
            reactions = reactions.filter((r) => r.emoji !== emoji);
          }
        }
        return { ...m, reactions };
      };

      setMessages((prev) => prev.map(removeReactions));
      setThreadMessages((prev) => prev.map(removeReactions));
    });

    setSocket(newSocket);

    return () => {
      newSocket.disconnect();
    };
  }, [activeChannel, activeThreadMessage]);

  // Load message history when active channel changes
  const loadChannelMessages = async (channelId: string, cursor?: string) => {
    setLoadingMessages(true);
    try {
      const res = await apiFetch(`/api/slack/messages?channelId=${channelId}${cursor ? `&cursor=${cursor}` : ""}`);
      const data = await res.json();
      if (data.success && Array.isArray(data.messages)) {
        if (cursor) {
          setMessages((prev) => [...data.messages, ...prev]);
        } else {
          setMessages(data.messages);
        }
        setNextCursor(data.nextCursor);
        setHasMoreMessages(!!data.hasMore);
      }
    } catch (e) {
      console.error("Error fetching channel messages:", e);
    } finally {
      setLoadingMessages(false);
    }
  };

  useEffect(() => {
    if (activeChannel) {
      setActiveThreadMessage(null);
      setThreadMessages([]);
      loadChannelMessages(activeChannel.id);
    }
  }, [activeChannel]);

  // Auto scroll to bottom
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  // Emit typing notification
  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setInputText(e.target.value);
    if (socket && activeChannel && currentUser) {
      socket.emit("slack:typing", {
        channelId: activeChannel.id,
        username: currentUser.name || "Usuario",
      });
    }
  };

  // Send new message
  const handleSendMessage = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!inputText.trim() || !activeChannel) return;

    const textToSend = inputText.trim();
    setInputText("");

    try {
      const res = await apiFetch("/api/slack/messages", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          channelId: activeChannel.id,
          text: textToSend,
        }),
      });
      const data = await res.json();
      if (data.success && data.message) {
        setMessages((prev) => [...prev.filter((m) => m.ts !== data.message.ts), data.message]);
      }
    } catch (err) {
      console.error("Error sending message to Slack:", err);
    }
  };

  // Load thread replies
  const handleOpenThread = async (msg: SlackMessage) => {
    setActiveThreadMessage(msg);
    setLoadingThread(true);
    try {
      const res = await apiFetch(`/api/slack/messages?channelId=${msg.channelId}&threadTs=${msg.ts}`);
      const data = await res.json();
      if (data.success && Array.isArray(data.messages)) {
        setThreadMessages(data.messages);
      }
    } catch (e) {
      console.error("Error fetching thread messages:", e);
    } finally {
      setLoadingThread(false);
    }
  };

  // Send thread reply
  const handleSendThreadReply = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!threadInputText.trim() || !activeChannel || !activeThreadMessage) return;

    const replyText = threadInputText.trim();
    setThreadInputText("");

    try {
      const res = await apiFetch("/api/slack/messages", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          channelId: activeChannel.id,
          text: replyText,
          threadTs: activeThreadMessage.ts,
        }),
      });
      const data = await res.json();
      if (data.success && data.message) {
        setThreadMessages((prev) => [...prev.filter((m) => m.ts !== data.message.ts), data.message]);
      }
    } catch (err) {
      console.error("Error sending thread reply:", err);
    }
  };

  // Add / remove reaction
  const handleToggleReaction = async (msg: SlackMessage, emoji: string) => {
    setShowEmojiPickerForMsg(null);
    const existingReaction = msg.reactions?.find((r) => r.emoji === emoji);

    try {
      if (existingReaction) {
        await apiFetch(`/api/slack/reactions?channelId=${msg.channelId}&ts=${msg.ts}&emoji=${emoji}`, {
          method: "DELETE",
        });
      } else {
        await apiFetch("/api/slack/reactions", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            channelId: msg.channelId,
            ts: msg.ts,
            emoji,
          }),
        });
      }
    } catch (err) {
      console.error("Error toggling reaction:", err);
    }
  };

  // Edit message
  const handleSaveEdit = async (msg: SlackMessage) => {
    if (!editingText.trim()) return;
    try {
      await apiFetch("/api/slack/messages", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          channelId: msg.channelId,
          ts: msg.ts,
          text: editingText.trim(),
        }),
      });
      setEditingMsgId(null);
    } catch (err) {
      console.error("Error editing message:", err);
    }
  };

  // Delete message
  const handleDeleteMessage = async (msg: SlackMessage) => {
    if (!window.confirm("¿Estás seguro de eliminar este mensaje en Slack?")) return;
    try {
      await apiFetch(`/api/slack/messages?channelId=${msg.channelId}&ts=${msg.ts}`, {
        method: "DELETE",
      });
    } catch (err) {
      console.error("Error deleting message:", err);
    }
  };

  const filteredChannels = channels.filter((c) =>
    c.name.toLowerCase().includes(channelSearch.toLowerCase())
  );

  return (
    <div className="flex flex-col h-[750px] max-h-[85vh] bg-gray-950 text-gray-100 rounded-2xl border border-gray-800 shadow-2xl overflow-hidden font-sans">
      {/* Top Banner Header */}
      <div className="bg-gray-900 border-b border-gray-800 px-5 py-3.5 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="p-2 bg-[#4A154B] text-white rounded-xl shadow-md flex items-center justify-center">
            <Slack className="w-5 h-5" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h2 className="font-bold text-sm text-white">Slack Workspace Client</h2>
              <span className="text-[10px] px-2 py-0.5 rounded-full font-mono bg-purple-950 text-purple-300 border border-purple-800/50 font-semibold">
                Socket Mode REAL-TIME
              </span>
            </div>
            <p className="text-[11px] text-gray-400">
              Sincronización bidireccional instantánea con canales y usuarios de Slack
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3">
          {/* Connection Status Indicator */}
          <div className="flex items-center gap-2 bg-gray-950/80 px-3 py-1.5 rounded-xl border border-gray-800 text-xs">
            <span
              className={`w-2 h-2 rounded-full ${
                slackStatus.isConnected ? "bg-emerald-400 animate-pulse" : "bg-amber-400"
              }`}
            ></span>
            <span className="font-medium text-gray-300">
              {slackStatus.isConnected ? "Conectado a Slack" : "Modo Local / Esperando Token"}
            </span>
            {slackStatus.teamName && (
              <span className="text-gray-500 font-mono">({slackStatus.teamName})</span>
            )}
          </div>

          <button
            onClick={fetchStatusAndChannels}
            className="p-2 bg-gray-800 hover:bg-gray-750 text-gray-300 rounded-xl transition cursor-pointer"
            title="Recargar datos"
          >
            <RefreshCw className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Main Container Layout */}
      <div className="flex flex-1 overflow-hidden">
        {/* Left Sidebar: Channels & Users */}
        <div className="w-64 bg-gray-900/90 border-r border-gray-800/80 flex flex-col flex-shrink-0">
          {/* Channel / User Tabs */}
          <div className="p-3 border-b border-gray-800/60 flex items-center gap-1 bg-gray-900">
            <button
              onClick={() => setActiveTab("channels")}
              className={`flex-1 py-1.5 text-xs font-semibold rounded-lg transition flex items-center justify-center gap-1.5 cursor-pointer ${
                activeTab === "channels"
                  ? "bg-purple-600 text-white shadow-sm"
                  : "text-gray-400 hover:text-white hover:bg-gray-800/50"
              }`}
            >
              <Hash className="w-3.5 h-3.5" /> Canales ({channels.length})
            </button>
            <button
              onClick={() => setActiveTab("users")}
              className={`flex-1 py-1.5 text-xs font-semibold rounded-lg transition flex items-center justify-center gap-1.5 cursor-pointer ${
                activeTab === "users"
                  ? "bg-purple-600 text-white shadow-sm"
                  : "text-gray-400 hover:text-white hover:bg-gray-800/50"
              }`}
            >
              <Users className="w-3.5 h-3.5" /> Usuarios ({users.length})
            </button>
          </div>

          {/* Search box */}
          <div className="p-2.5">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-gray-500 absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                placeholder={activeTab === "channels" ? "Buscar canal..." : "Buscar usuario..."}
                value={channelSearch}
                onChange={(e) => setChannelSearch(e.target.value)}
                className="w-full bg-gray-950 border border-gray-800 focus:border-purple-500 rounded-lg pl-8 pr-3 py-1.5 text-xs text-white placeholder-gray-500 focus:outline-none"
              />
            </div>
          </div>

          {/* List Content */}
          <div className="flex-1 overflow-y-auto px-2 space-y-1 py-1 custom-scrollbar">
            {activeTab === "channels" ? (
              filteredChannels.length === 0 ? (
                <div className="p-4 text-center text-xs text-gray-500">No se encontraron canales</div>
              ) : (
                filteredChannels.map((ch) => {
                  const isActive = activeChannel?.id === ch.id;
                  return (
                    <button
                      key={ch.id}
                      onClick={() => setActiveChannel(ch)}
                      className={`w-full text-left px-3 py-2 rounded-xl text-xs font-medium transition flex items-center justify-between group cursor-pointer ${
                        isActive
                          ? "bg-purple-600/20 text-purple-300 border border-purple-500/30 font-semibold"
                          : "text-gray-300 hover:bg-gray-800/60 hover:text-white"
                      }`}
                    >
                      <div className="flex items-center gap-2 truncate">
                        {ch.isPrivate ? (
                          <Lock className="w-3.5 h-3.5 text-amber-400 flex-shrink-0" />
                        ) : (
                          <Hash className="w-3.5 h-3.5 text-gray-400 flex-shrink-0 group-hover:text-purple-400" />
                        )}
                        <span className="truncate">{ch.name}</span>
                      </div>
                      {ch.numMembers !== undefined && (
                        <span className="text-[10px] text-gray-500 font-mono">{ch.numMembers}</span>
                      )}
                    </button>
                  );
                })
              )
            ) : (
              users
                .filter(
                  (u) =>
                    u.name.toLowerCase().includes(channelSearch.toLowerCase()) ||
                    (u.realName && u.realName.toLowerCase().includes(channelSearch.toLowerCase()))
                )
                .map((u) => (
                  <div
                    key={u.id}
                    className="px-3 py-2 rounded-xl text-xs transition flex items-center gap-2 hover:bg-gray-800/50"
                  >
                    <div className="relative flex-shrink-0">
                      {u.avatarUrl ? (
                        <img src={u.avatarUrl} alt={u.name} className="w-6 h-6 rounded-full object-cover" />
                      ) : (
                        <div className="w-6 h-6 rounded-full bg-purple-900/60 border border-purple-700/50 flex items-center justify-center text-[10px] font-bold text-purple-300">
                          {u.name.substring(0, 2).toUpperCase()}
                        </div>
                      )}
                      <span
                        className={`absolute -bottom-0.5 -right-0.5 w-2 h-2 rounded-full border border-gray-900 ${
                          u.isOnline ? "bg-emerald-400" : "bg-gray-600"
                        }`}
                      ></span>
                    </div>
                    <div className="truncate flex-1">
                      <div className="font-medium text-gray-200 flex items-center gap-1 truncate">
                        <span className="truncate">{u.realName || u.name}</span>
                        {u.isBot && <Bot className="w-3 h-3 text-cyan-400 flex-shrink-0" />}
                      </div>
                      {u.statusText && <p className="text-[10px] text-gray-500 truncate">{u.statusText}</p>}
                    </div>
                  </div>
                ))
            )}
          </div>
        </div>

        {/* Center Chat View */}
        <div className="flex-1 flex flex-col bg-gray-950 overflow-hidden">
          {/* Active Channel Header */}
          {activeChannel ? (
            <div className="bg-gray-900/60 border-b border-gray-800 px-5 py-3 flex items-center justify-between flex-shrink-0">
              <div className="flex items-center gap-2.5">
                {activeChannel.isPrivate ? (
                  <Lock className="w-4 h-4 text-amber-400" />
                ) : (
                  <Hash className="w-4 h-4 text-purple-400" />
                )}
                <div>
                  <h3 className="font-bold text-sm text-white flex items-center gap-2">
                    {activeChannel.name}
                  </h3>
                  {activeChannel.topic && (
                    <p className="text-[11px] text-gray-400 truncate max-w-md">{activeChannel.topic}</p>
                  )}
                </div>
              </div>

              <div className="text-xs text-gray-400 flex items-center gap-2">
                <Users className="w-3.5 h-3.5 text-gray-500" />
                <span>{activeChannel.numMembers || 1} miembros</span>
              </div>
            </div>
          ) : (
            <div className="bg-gray-900/60 border-b border-gray-800 px-5 py-3 text-xs text-gray-400">
              Selecciona un canal para comenzar a chatear
            </div>
          )}

          {/* Messages History List */}
          <div className="flex-1 overflow-y-auto p-4 space-y-4 custom-scrollbar">
            {/* Load More Button */}
            {hasMoreMessages && (
              <div className="flex justify-center pb-2">
                <button
                  onClick={() => activeChannel && loadChannelMessages(activeChannel.id, nextCursor)}
                  disabled={loadingMessages}
                  className="px-3 py-1.5 bg-gray-800 hover:bg-gray-700 text-gray-300 rounded-xl text-xs font-medium transition flex items-center gap-2 cursor-pointer"
                >
                  {loadingMessages ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : "Cargar mensajes anteriores..."}
                </button>
              </div>
            )}

            {messages.length === 0 ? (
              <div className="flex flex-col items-center justify-center h-full text-center py-12 text-gray-500 space-y-2">
                <MessageSquare className="w-10 h-10 text-gray-700" />
                <p className="text-sm font-medium text-gray-400">No hay mensajes aún en este canal</p>
                <p className="text-xs text-gray-600 max-w-xs">
                  Sé el primero en enviar un mensaje desde DevWorkspace o desde tu cliente oficial de Slack.
                </p>
              </div>
            ) : (
              messages.map((msg) => {
                const isEditing = editingMsgId === msg.id;

                return (
                  <div
                    key={msg.id || msg.ts}
                    className="group relative flex gap-3 p-2.5 hover:bg-gray-900/40 rounded-2xl transition border border-transparent hover:border-gray-800/50"
                  >
                    {/* User Avatar */}
                    {msg.userAvatar ? (
                      <img
                        src={msg.userAvatar}
                        alt={msg.username}
                        className="w-9 h-9 rounded-full object-cover flex-shrink-0 mt-0.5 border border-gray-800"
                      />
                    ) : (
                      <div className="w-9 h-9 rounded-full bg-purple-900/50 border border-purple-700/40 flex items-center justify-center font-bold text-xs text-purple-300 flex-shrink-0 mt-0.5">
                        {msg.username.substring(0, 2).toUpperCase()}
                      </div>
                    )}

                    {/* Message Body */}
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 mb-1">
                        <span className="font-bold text-xs text-white">{msg.username}</span>
                        {msg.isBot && (
                          <span className="text-[9px] bg-cyan-950 text-cyan-300 px-1.5 py-0.2 rounded border border-cyan-800/50 font-mono font-semibold">
                            BOT
                          </span>
                        )}
                        <span className="text-[10px] text-gray-500 font-mono">
                          {new Date(parseFloat(msg.ts) * 1000).toLocaleTimeString([], {
                            hour: "2-digit",
                            minute: "2-digit",
                          })}
                        </span>
                        {msg.isEdited && <span className="text-[10px] text-gray-500 italic">(editado)</span>}
                      </div>

                      {/* Content or Edit Form */}
                      {isEditing ? (
                        <div className="space-y-2 mt-1">
                          <input
                            type="text"
                            value={editingText}
                            onChange={(e) => setEditingText(e.target.value)}
                            className="w-full bg-gray-900 border border-purple-500/50 rounded-xl px-3 py-1.5 text-xs text-white focus:outline-none"
                          />
                          <div className="flex items-center gap-2">
                            <button
                              onClick={() => handleSaveEdit(msg)}
                              className="px-2.5 py-1 bg-purple-600 hover:bg-purple-500 text-white rounded-lg text-xs font-semibold cursor-pointer"
                            >
                              Guardar
                            </button>
                            <button
                              onClick={() => setEditingMsgId(null)}
                              className="px-2.5 py-1 bg-gray-800 hover:bg-gray-700 text-gray-300 rounded-lg text-xs font-semibold cursor-pointer"
                            >
                              Cancelar
                            </button>
                          </div>
                        </div>
                      ) : (
                        <p className="text-xs text-gray-200 leading-relaxed break-words whitespace-pre-wrap">
                          {msg.text}
                        </p>
                      )}

                      {/* Reactions Row */}
                      {msg.reactions && msg.reactions.length > 0 && (
                        <div className="flex flex-wrap items-center gap-1.5 mt-2">
                          {msg.reactions.map((r, idx) => (
                            <button
                              key={idx}
                              onClick={() => handleToggleReaction(msg, r.emoji)}
                              className="px-2 py-0.5 rounded-full bg-gray-900 hover:bg-gray-800 border border-gray-800 text-xs font-mono text-gray-300 flex items-center gap-1 transition cursor-pointer"
                            >
                              <span>{r.emoji}</span>
                              <span className="text-[10px] font-bold text-gray-400">{r.count}</span>
                            </button>
                          ))}
                        </div>
                      )}

                      {/* Thread Replies Button */}
                      {(msg.replyCount || 0) > 0 && (
                        <button
                          onClick={() => handleOpenThread(msg)}
                          className="mt-2 text-[11px] font-semibold text-purple-400 hover:text-purple-300 flex items-center gap-1 cursor-pointer"
                        >
                          <CornerDownRight className="w-3.5 h-3.5" />
                          <span>{msg.replyCount} respuestas en hilo</span>
                        </button>
                      )}
                    </div>

                    {/* Action Hover Bar */}
                    <div className="absolute right-3 top-2 hidden group-hover:flex items-center gap-1 bg-gray-900 border border-gray-800 rounded-xl p-1 shadow-lg">
                      <div className="relative">
                        <button
                          onClick={() => setShowEmojiPickerForMsg(showEmojiPickerForMsg === msg.id ? null : msg.id)}
                          className="p-1.5 hover:bg-gray-800 text-gray-400 hover:text-amber-400 rounded-lg transition cursor-pointer"
                          title="Añadir reacción"
                        >
                          <Smile className="w-3.5 h-3.5" />
                        </button>

                        {/* Quick Emoji Picker Popup */}
                        {showEmojiPickerForMsg === msg.id && (
                          <div className="absolute right-0 top-8 bg-gray-900 border border-gray-800 rounded-2xl p-2 shadow-2xl flex items-center gap-1 z-50">
                            {COMMON_EMOJIS.map((e) => (
                              <button
                                key={e}
                                onClick={() => handleToggleReaction(msg, e)}
                                className="p-1.5 hover:bg-gray-800 rounded-lg text-sm transition cursor-pointer"
                              >
                                {e}
                              </button>
                            ))}
                          </div>
                        )}
                      </div>

                      <button
                        onClick={() => handleOpenThread(msg)}
                        className="p-1.5 hover:bg-gray-800 text-gray-400 hover:text-purple-400 rounded-lg transition cursor-pointer"
                        title="Responder en Hilo"
                      >
                        <MessageSquare className="w-3.5 h-3.5" />
                      </button>

                      <button
                        onClick={() => {
                          setEditingMsgId(msg.id);
                          setEditingText(msg.text);
                        }}
                        className="p-1.5 hover:bg-gray-800 text-gray-400 hover:text-blue-400 rounded-lg transition cursor-pointer"
                        title="Editar mensaje"
                      >
                        <Edit2 className="w-3.5 h-3.5" />
                      </button>

                      <button
                        onClick={() => handleDeleteMessage(msg)}
                        className="p-1.5 hover:bg-gray-800 text-gray-400 hover:text-red-400 rounded-lg transition cursor-pointer"
                        title="Eliminar mensaje"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })
            )}

            <div ref={messagesEndRef} />
          </div>

          {/* Typing Indicator */}
          {typingUsers.size > 0 && (
            <div className="px-5 py-1 text-[11px] text-purple-400 italic flex items-center gap-1.5 bg-gray-950/80">
              <span className="w-2 h-2 rounded-full bg-purple-400 animate-ping"></span>
              <span>
                {Array.from(typingUsers).join(", ")} {typingUsers.size === 1 ? "está" : "están"} escribiendo...
              </span>
            </div>
          )}

          {/* Input Box */}
          <form onSubmit={handleSendMessage} className="p-4 bg-gray-900 border-t border-gray-800">
            <div className="relative flex items-center bg-gray-950 rounded-xl border border-gray-800 focus-within:border-purple-500/80 transition shadow-inner">
              <input
                type="text"
                placeholder={
                  activeChannel
                    ? `Enviar mensaje a #${activeChannel.name}...`
                    : "Selecciona un canal para escribir..."
                }
                value={inputText}
                onChange={handleInputChange}
                disabled={!activeChannel}
                className="w-full bg-transparent px-4 py-3 text-xs text-white placeholder-gray-500 focus:outline-none"
              />
              <button
                type="submit"
                disabled={!inputText.trim() || !activeChannel}
                className={`mr-2 p-2 rounded-lg font-semibold transition flex items-center justify-center cursor-pointer ${
                  inputText.trim() && activeChannel
                    ? "bg-purple-600 hover:bg-purple-500 text-white shadow-md shadow-purple-600/20"
                    : "bg-gray-800 text-gray-600 cursor-not-allowed"
                }`}
              >
                <Send className="w-4 h-4" />
              </button>
            </div>
          </form>
        </div>

        {/* Thread Drawer (if thread opened) */}
        {activeThreadMessage && (
          <div className="w-80 bg-gray-900 border-l border-gray-800 flex flex-col flex-shrink-0">
            <div className="p-3 border-b border-gray-800 flex items-center justify-between">
              <h4 className="font-bold text-xs text-white flex items-center gap-1.5">
                <MessageSquare className="w-3.5 h-3.5 text-purple-400" /> Hilo de conversación
              </h4>
              <button
                onClick={() => setActiveThreadMessage(null)}
                className="p-1 hover:bg-gray-800 text-gray-400 hover:text-white rounded-lg transition cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Parent Message Header */}
            <div className="p-3 bg-gray-950/60 border-b border-gray-800 text-xs space-y-1">
              <div className="flex items-center gap-2">
                <span className="font-bold text-white">{activeThreadMessage.username}</span>
                <span className="text-[10px] text-gray-500">
                  {new Date(parseFloat(activeThreadMessage.ts) * 1000).toLocaleTimeString([], {
                    hour: "2-digit",
                    minute: "2-digit",
                  })}
                </span>
              </div>
              <p className="text-gray-300">{activeThreadMessage.text}</p>
            </div>

            {/* Thread Replies */}
            <div className="flex-1 overflow-y-auto p-3 space-y-3 custom-scrollbar">
              {loadingThread ? (
                <div className="flex justify-center py-6 text-gray-500">
                  <RefreshCw className="w-5 h-5 animate-spin text-purple-400" />
                </div>
              ) : threadMessages.length === 0 ? (
                <div className="text-center py-8 text-xs text-gray-500">
                  Sin respuestas aún. ¡Sé el primero!
                </div>
              ) : (
                threadMessages.map((m) => (
                  <div key={m.id || m.ts} className="space-y-1 bg-gray-950/40 p-2.5 rounded-xl border border-gray-800/40">
                    <div className="flex items-center gap-2">
                      <span className="font-bold text-xs text-white">{m.username}</span>
                      <span className="text-[9px] text-gray-500">
                        {new Date(parseFloat(m.ts) * 1000).toLocaleTimeString([], {
                          hour: "2-digit",
                          minute: "2-digit",
                        })}
                      </span>
                    </div>
                    <p className="text-xs text-gray-300 break-words">{m.text}</p>
                  </div>
                ))
              )}
            </div>

            {/* Reply Input Form */}
            <form onSubmit={handleSendThreadReply} className="p-3 bg-gray-950 border-t border-gray-800">
              <div className="flex items-center bg-gray-900 rounded-xl border border-gray-800 px-3 py-1.5">
                <input
                  type="text"
                  placeholder="Responder en el hilo..."
                  value={threadInputText}
                  onChange={(e) => setThreadInputText(e.target.value)}
                  className="w-full bg-transparent text-xs text-white placeholder-gray-500 focus:outline-none"
                />
                <button
                  type="submit"
                  disabled={!threadInputText.trim()}
                  className="p-1.5 text-purple-400 hover:text-purple-300 disabled:text-gray-600 transition cursor-pointer"
                >
                  <Send className="w-3.5 h-3.5" />
                </button>
              </div>
            </form>
          </div>
        )}
      </div>
    </div>
  );
};
