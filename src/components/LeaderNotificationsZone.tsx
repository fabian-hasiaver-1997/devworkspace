import React from 'react';
import { Bell, MessageSquare, GitPullRequest, AlertCircle, CheckCircle, UserPlus, Zap } from 'lucide-react';
import { Task, ChatMessage } from '../types';

interface LeaderNotificationsZoneProps {
  tasks: Task[];
  messages: ChatMessage[];
}

export default function LeaderNotificationsZone({ tasks, messages }: LeaderNotificationsZoneProps) {
  // Derive notifications from tasks and messages
  const notifications = [
    ...messages.filter(m => m.isSystem).map(m => ({
      id: m.id,
      type: 'message' as const,
      title: 'Nuevo Mensaje del Sistema',
      desc: m.text,
      time: m.createdAt
    })),
    ...tasks.filter(t => t.githubPrNumber).map(t => ({
      id: `pr-${t.id}`,
      type: 'pr' as const,
      title: `Nuevo Pull Request: ${t.title}`,
      desc: `PR #${t.githubPrNumber} abierto para la rama ${t.branchName}`,
      time: t.updatedAt
    }))
  ].sort((a, b) => new Date(b.time).getTime() - new Date(a.time).getTime()).slice(0, 5);

  return (
    <div className="h-full flex flex-col min-w-0">
      <h2 className="text-xs font-semibold text-gray-400 uppercase tracking-wider flex items-center gap-2 mb-4 shrink-0">
        <Bell className="w-4 h-4 text-amber-400" /> Centro de Notificaciones
      </h2>
      
      <div className="space-y-3 min-w-0 flex-1 overflow-y-auto pr-1">
        {notifications.length === 0 ? (
          <p className="text-xs text-gray-500 italic text-center">No hay notificaciones nuevas.</p>
        ) : (
          notifications.map(n => (
            <div key={n.id} className="bg-gray-800 p-3 rounded flex gap-3 text-xs text-gray-200 overflow-hidden min-w-0">
              {n.type === 'message' ? <MessageSquare className="w-4 h-4 text-blue-400 shrink-0" /> : <GitPullRequest className="w-4 h-4 text-emerald-400 shrink-0" />}
              <div className="min-w-0 flex-1">
                <div className="font-semibold text-gray-100 truncate">{n.title}</div>
                <div className="text-gray-400 text-[10px] break-all whitespace-normal">{n.desc}</div>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
