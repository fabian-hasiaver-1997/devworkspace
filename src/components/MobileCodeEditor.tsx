import React, { useState } from 'react';
import Editor from '@monaco-editor/react';

interface MobileCodeEditorProps {
  initialCode: string;
  onSave: (code: string) => void;
}

export default function MobileCodeEditor({ initialCode, onSave }: MobileCodeEditorProps) {
  const [code, setCode] = useState(initialCode);
  return (
    <div className="h-[400px] w-full border border-gray-800 rounded-lg overflow-hidden flex flex-col">
      <Editor
        height="350px"
        defaultLanguage="javascript"
        defaultValue={initialCode}
        theme="vs-dark"
        onChange={(value) => setCode(value || "")}
        options={{ fontSize: 12, minimap: { enabled: false }, wordWrap: 'on' }}
      />
      <button 
        onClick={() => onSave(code)}
        className="bg-indigo-600 hover:bg-indigo-500 text-white p-2 text-xs font-bold cursor-pointer"
      >
        Guardar Cambios
      </button>
    </div>
  );
}
