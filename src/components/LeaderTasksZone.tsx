import React, { useState } from 'react';
import { CheckSquare, Search, GitPullRequest, User, AlertCircle, CheckCircle2, Clock, PlayCircle, Tag } from 'lucide-react';
import { Task, WorkerProfile } from '../types';

interface LeaderTasksZoneProps {
  tasks: Task[];
  workers?: WorkerProfile[];
  onSelectTaskForAssign?: (task: Task) => void;
  onCreatePR?: (taskId: string) => void;
}

export default function LeaderTasksZone({ tasks, workers = [], onSelectTaskForAssign, onCreatePR }: LeaderTasksZoneProps) {
  const [filter, setFilter] = useState<'All' | 'Pendientes' | 'En progreso' | 'Bloqueadas' | 'Finalizadas' | 'En revisión'>('All');
  const [search, setSearch] = useState('');
  const [priorityFilter, setPriorityFilter] = useState<string>('all');

  const filteredTasks = tasks.filter(task => {
    const matchesStatus = filter === 'All' || task.listName === filter;
    const matchesSearch = search === '' || 
      task.title.toLowerCase().includes(search.toLowerCase()) || 
      (task.description && task.description.toLowerCase().includes(search.toLowerCase())) ||
      (task.branchName && task.branchName.toLowerCase().includes(search.toLowerCase()));
    const matchesPriority = priorityFilter === 'all' || task.priority === priorityFilter;
    return matchesStatus && matchesSearch && matchesPriority;
  });

  const statuses = ['All', 'Pendientes', 'En progreso', 'Bloqueadas', 'Finalizadas', 'En revisión'] as const;

  return (
    <div className="h-full flex flex-col min-w-0">
      <div className="flex items-center justify-between mb-3 shrink-0">
        <h2 className="text-xs font-semibold text-gray-400 uppercase tracking-wider flex items-center gap-2">
           <CheckSquare className="w-4 h-4 text-emerald-400" /> Tareas del Proyecto ({filteredTasks.length})
        </h2>
      </div>

      {/* Search Bar & Filters */}
      <div className="space-y-2 mb-3 shrink-0">
        <div className="relative">
          <Search className="w-3.5 h-3.5 text-gray-400 absolute left-2.5 top-2.5" />
          <input
            type="text"
            placeholder="Buscar por título, rama o contenido..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full pl-8 pr-3 py-1.5 bg-gray-900 border border-gray-700/80 rounded text-xs text-gray-200 focus:outline-none focus:border-indigo-500 placeholder-gray-500"
          />
        </div>

        <div className="flex gap-1.5 overflow-x-auto pb-1 min-w-0 scrollbar-none">
          {statuses.map(s => (
            <button 
              key={s} 
              onClick={() => setFilter(s)}
              className={`px-2.5 py-1 text-[11px] rounded-md whitespace-nowrap cursor-pointer transition ${filter === s ? 'bg-indigo-600 text-white font-medium' : 'bg-gray-800 text-gray-400 hover:bg-gray-700'}`}
            >
              {s}
            </button>
          ))}
        </div>
      </div>

      {/* Tasks List */}
      <div className="space-y-2.5 overflow-y-auto min-w-0 flex-1 pr-1">
        {filteredTasks.length === 0 ? (
          <div className="p-6 text-center bg-gray-800/40 border border-dashed border-gray-700 rounded-lg">
            <p className="text-xs text-gray-400 italic">No se encontraron tareas con los filtros seleccionados.</p>
          </div>
        ) : (
          filteredTasks.map(task => {
            const assignee = workers.find(w => w.id === task.assigneeId);
            const pipelineStatus = task.pipelineStatus || (task.githubPrNumber ? 'success' : task.branchName ? 'running' : 'queued');

            return (
              <div key={task.id} className="bg-gray-800/90 hover:bg-gray-800 border border-gray-700/60 p-3 rounded-lg text-sm text-gray-200 transition space-y-2">
                <div className="flex items-start justify-between gap-2">
                  <div className="font-medium text-indigo-300 text-xs leading-snug">{task.title}</div>
                  <span className={`px-2 py-0.5 rounded text-[10px] font-semibold uppercase tracking-wider shrink-0 ${
                    task.listName === 'Finalizadas' ? 'bg-emerald-950/80 text-emerald-400 border border-emerald-800/50' :
                    task.listName === 'En progreso' ? 'bg-blue-950/80 text-blue-400 border border-blue-800/50' :
                    task.listName === 'Bloqueadas' ? 'bg-red-950/80 text-red-400 border border-red-800/50' :
                    'bg-gray-900 text-gray-400 border border-gray-700'
                  }`}>
                    {task.listName}
                  </span>
                </div>

                {task.description && (
                  <p className="text-[11px] text-gray-400 line-clamp-2 leading-relaxed">
                    {task.description}
                  </p>
                )}

                {/* Details Bar */}
                <div className="flex items-center justify-between text-[11px] text-gray-400 pt-1 border-t border-gray-700/40">
                  <div className="flex items-center gap-2">
                    {/* Assignee Badge */}
                    <div className="flex items-center gap-1 bg-gray-900 px-2 py-0.5 rounded border border-gray-700/50">
                      <User className="w-3 h-3 text-indigo-400" />
                      <span className="text-gray-300 truncate max-w-[100px]">
                        {assignee ? assignee.name : "Sin asignar"}
                      </span>
                    </div>

                    {/* CI/CD Pipeline Badge */}
                    <div className={`flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-medium ${
                      pipelineStatus === 'success' ? 'bg-emerald-900/30 text-emerald-400 border border-emerald-800/40' :
                      pipelineStatus === 'failed' ? 'bg-red-900/30 text-red-400 border border-red-800/40' :
                      pipelineStatus === 'running' ? 'bg-amber-900/30 text-amber-400 border border-amber-800/40' :
                      'bg-gray-900 text-gray-500 border border-gray-800'
                    }`}>
                      {pipelineStatus === 'success' && <CheckCircle2 className="w-2.5 h-2.5" />}
                      {pipelineStatus === 'running' && <Clock className="w-2.5 h-2.5 animate-spin" />}
                      {pipelineStatus === 'failed' && <AlertCircle className="w-2.5 h-2.5" />}
                      <span>CI: {pipelineStatus.toUpperCase()}</span>
                    </div>
                  </div>

                  {/* Actions */}
                  <div className="flex items-center gap-1.5">
                    {onSelectTaskForAssign && (
                      <button
                        onClick={() => onSelectTaskForAssign(task)}
                        className="text-[10px] bg-indigo-900/40 hover:bg-indigo-800/60 text-indigo-300 border border-indigo-700/50 px-2 py-0.5 rounded transition cursor-pointer"
                      >
                        Asignar
                      </button>
                    )}
                    {task.branchName && !task.githubPrNumber && onCreatePR && (
                      <button
                        onClick={() => onCreatePR(task.id)}
                        className="text-[10px] bg-emerald-900/40 hover:bg-emerald-800/60 text-emerald-300 border border-emerald-700/50 px-2 py-0.5 rounded flex items-center gap-1 transition cursor-pointer"
                      >
                        <GitPullRequest className="w-2.5 h-2.5" />
                        Crear PR
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
