import React, { useState } from 'react';
import { CheckSquare } from 'lucide-react';
import { Task } from '../types';

interface LeaderTasksZoneProps {
  tasks: Task[];
}

export default function LeaderTasksZone({ tasks }: LeaderTasksZoneProps) {
  const [filter, setFilter] = useState<'All' | 'Pendientes' | 'En progreso' | 'Bloqueadas' | 'Finalizadas' | 'En revisión'>('All');

  const filteredTasks = filter === 'All' ? tasks : tasks.filter(t => t.listName === filter);

  const statuses = ['All', 'Pendientes', 'En progreso', 'Bloqueadas', 'Finalizadas', 'En revisión'] as const;

  return (
    <div className="bg-gray-900 border border-gray-800 rounded-lg p-4 h-full">
      <h2 className="text-xs font-semibold text-gray-400 uppercase tracking-wider flex items-center gap-2 mb-4">
        <CheckSquare className="w-4 h-4 text-emerald-400" /> Mis Tareas
      </h2>
      
      <div className="flex gap-2 mb-4 overflow-x-auto pb-2">
        {statuses.map(s => (
          <button 
            key={s} 
            onClick={() => setFilter(s)}
            className={`px-3 py-1 text-xs rounded-full whitespace-nowrap ${filter === s ? 'bg-indigo-600 text-white' : 'bg-gray-800 text-gray-400 hover:bg-gray-700'}`}
          >
            {s}
          </button>
        ))}
      </div>

      <div className="space-y-2 max-h-96 overflow-y-auto">
        {filteredTasks.length === 0 ? (
          <p className="text-xs text-gray-500 italic">No hay tareas en este estado.</p>
        ) : (
          filteredTasks.map(task => (
            <div key={task.id} className="bg-gray-800 p-3 rounded text-sm text-gray-200 overflow-hidden flex flex-col min-w-0">
              <div className="font-medium text-indigo-300 truncate min-w-0">{task.title}</div>
              <div className="text-xs text-gray-500 truncate min-w-0">{task.listName}</div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
