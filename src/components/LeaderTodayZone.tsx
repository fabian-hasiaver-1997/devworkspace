import React from 'react';
import { Briefcase } from 'lucide-react';

export default function LeaderTodayZone() {
  return (
    <div className="bg-gray-900 border border-gray-800 rounded-lg p-4 mb-4">
      <h2 className="text-xs font-semibold text-gray-400 uppercase tracking-wider flex items-center gap-2 mb-2">
        <Briefcase className="w-4 h-4 text-indigo-400" /> Mi Trabajo de Hoy
      </h2>
      <p className="text-sm text-gray-300">Zona de Trabajo Superior en progreso.</p>
    </div>
  );
}
