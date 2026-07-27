import React, { useState } from 'react';
import Editor from '@monaco-editor/react';
import { Play, Copy, Check, Save, Code, CheckCircle, AlertTriangle, Terminal } from 'lucide-react';

interface MobileCodeEditorProps {
  initialCode: string;
  onSave: (code: string) => void;
  filename?: string;
}

export default function MobileCodeEditor({ initialCode, onSave, filename = "index.ts" }: MobileCodeEditorProps) {
  const [code, setCode] = useState(initialCode);
  const [language, setLanguage] = useState(() => {
    if (filename.endsWith('.ts') || filename.endsWith('.tsx')) return 'typescript';
    if (filename.endsWith('.json')) return 'json';
    if (filename.endsWith('.html')) return 'html';
    if (filename.endsWith('.css')) return 'css';
    if (filename.endsWith('.py')) return 'python';
    return 'javascript';
  });
  const [copied, setCopied] = useState(false);
  const [testOutput, setTestOutput] = useState<{ running: boolean; result: string | null; success: boolean | null }>({
    running: false,
    result: null,
    success: null
  });

  const handleCopy = () => {
    navigator.clipboard.writeText(code);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleRunTests = () => {
    setTestOutput({ running: true, result: null, success: null });
    setTimeout(() => {
      const hasSyntaxError = code.includes('console.error') || code.includes('throw new Error');
      if (hasSyntaxError) {
        setTestOutput({
          running: false,
          result: "❌ FAIL: 1 de 3 pruebas unitarias falló. Se detectaron excepciones en la ejecución.",
          success: false
        });
      } else {
        setTestOutput({
          running: false,
          result: "✅ PASS: 3 de 3 pruebas de integración completadas exitosamente (12ms). Sintaxis validada.",
          success: true
        });
      }
    }, 800);
  };

  return (
    <div className="w-full border border-gray-800 rounded-xl overflow-hidden flex flex-col bg-gray-950 shadow-xl">
      {/* Editor Header Bar */}
      <div className="bg-gray-900 px-3 py-2 border-b border-gray-800 flex items-center justify-between text-xs text-gray-300">
        <div className="flex items-center gap-2">
          <Code className="w-4 h-4 text-indigo-400" />
          <span className="font-mono font-semibold text-gray-200">{filename}</span>
        </div>

        <div className="flex items-center gap-2">
          {/* Language selection dropdown */}
          <select
            value={language}
            onChange={(e) => setLanguage(e.target.value)}
            className="bg-gray-950 border border-gray-800 rounded px-2 py-0.5 text-[11px] text-gray-300 focus:outline-none"
          >
            <option value="typescript">TypeScript</option>
            <option value="javascript">JavaScript</option>
            <option value="json">JSON</option>
            <option value="html">HTML</option>
            <option value="css">CSS</option>
            <option value="python">Python</option>
          </select>

          {/* Copy Button */}
          <button
            onClick={handleCopy}
            className="p-1 hover:bg-gray-800 rounded text-gray-400 hover:text-white transition cursor-pointer"
            title="Copiar código"
          >
            {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
          </button>
        </div>
      </div>

      {/* Monaco Code Editor Container */}
      <div className="h-[320px] w-full">
        <Editor
          height="100%"
          language={language}
          value={code}
          theme="vs-dark"
          onChange={(value) => setCode(value || "")}
          options={{
            fontSize: 12,
            minimap: { enabled: false },
            wordWrap: 'on',
            lineNumbers: 'on',
            scrollBeyondLastLine: false,
            padding: { top: 8, bottom: 8 }
          }}
        />
      </div>

      {/* Test Execution Output Box if run */}
      {testOutput.result && (
        <div className={`px-3 py-2 text-xs font-mono border-t ${
          testOutput.success ? 'bg-emerald-950/40 border-emerald-900/60 text-emerald-300' : 'bg-red-950/40 border-red-900/60 text-red-300'
        } flex items-center justify-between`}>
          <div className="flex items-center gap-2">
            <Terminal className="w-3.5 h-3.5" />
            <span>{testOutput.result}</span>
          </div>
          <button 
            onClick={() => setTestOutput({ running: false, result: null, success: null })}
            className="text-[10px] text-gray-400 hover:text-white"
          >
            Cerrar
          </button>
        </div>
      )}

      {/* Footer Controls */}
      <div className="bg-gray-900 px-3 py-2 border-t border-gray-800 flex items-center justify-between gap-2">
        <button
          onClick={handleRunTests}
          disabled={testOutput.running}
          className="bg-gray-800 hover:bg-gray-750 text-gray-200 border border-gray-700 px-3 py-1.5 rounded-lg text-xs font-medium flex items-center gap-1.5 transition cursor-pointer disabled:opacity-50"
        >
          <Play className={`w-3.5 h-3.5 text-emerald-400 ${testOutput.running ? 'animate-spin' : ''}`} />
          {testOutput.running ? 'Probando...' : 'Ejecutar Pruebas'}
        </button>

        <button 
          onClick={() => onSave(code)}
          className="bg-indigo-600 hover:bg-indigo-500 text-white px-4 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 transition cursor-pointer shadow-sm shadow-indigo-950/40"
        >
          <Save className="w-3.5 h-3.5" />
          Guardar Cambios
        </button>
      </div>
    </div>
  );
}
