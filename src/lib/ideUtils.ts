import { IdeType, WorkerProfile } from "../types";

export const getExtensionsForIde = (
  ideType: IdeType,
  ideConnections: any,
  activeWorker: WorkerProfile
) => {
  const conn = ideConnections?.[ideType];
  const isLinked = conn?.linked;

  if (ideType === "vscode") {
    return [
      {
        name: "GitHub Accounts Sync",
        icon: "🐱",
        status: isLinked ? "ACTIVE" : "NOT_LINKED",
        description: "Sincroniza la configuración nativa, atajos de teclado y el perfil de VS Code mediante GitHub.",
        meta: isLinked ? `@${conn.username} (Settings Sync)` : "Requiere vinculación en panel de perfil"
      },
      {
        name: "GitHub Copilot",
        icon: "🤖",
        status: isLinked ? "ACTIVE" : "NOT_LINKED",
        description: "Sugerencias de código inteligentes impulsadas por IA utilizando tu perfil sincronizado.",
        meta: isLinked ? "Modo Copiloto Pro Activo" : "Requiere iniciar sesión en GitHub"
      },
      {
        name: "GitLens - Git Supercharged",
        icon: "🔍",
        status: "ACTIVE",
        description: "Visualiza la autoría de código mediante anotaciones de git blame en línea de manera automática.",
        meta: isLinked ? `Autor: ${activeWorker?.name || "Dev"}` : "Modo Invitado"
      },
      {
        name: "Prettier - Code Formatter",
        icon: "✨",
        status: "ACTIVE",
        description: "Formatea el código de forma consistente al guardar cualquier archivo.",
        meta: "Formateador por Defecto"
      }
    ];
  } else if (ideType === "cursor") {
    return [
      {
        name: "Cursor AI Composer & Copilot",
        icon: "⚡",
        status: "ACTIVE",
        description: "Generación de código por chat y autocompletado nativo de múltiples líneas.",
        meta: `Modelo: ${conn?.model || "gemini-3.5-flash"}`
      },
      {
        name: "VS Code Settings Sync",
        icon: "🔄",
        status: isLinked ? "ACTIVE" : "NOT_LINKED",
        description: "Importa temas, extensiones y keybindings de tu configuración de VS Code sincronizada.",
        meta: isLinked ? "Sincronización Completa" : "Inactivo"
      },
      {
        name: "ESLint",
        icon: "✅",
        status: "ACTIVE",
        description: "Análisis estático de código en tiempo real para prevenir errores de compilación.",
        meta: "Reglas de Producción"
      }
    ];
  } else if (ideType === "webstorm") {
    return [
      {
        name: "JetBrains AI Assistant",
        icon: "🧠",
        status: isLinked ? "ACTIVE" : "NOT_LINKED",
        description: "Generación de código y refactorizaciones inteligentes nativas de JetBrains.",
        meta: isLinked ? `Licencia: ${conn.accountEmail || "Activa"}` : "Requiere Cuenta Activa"
      },
      {
        name: "GitToolBox",
        icon: "📦",
        status: "ACTIVE",
        description: "Muestra información de ramas y commits en la línea de edición activa.",
        meta: "En Línea Activo"
      },
      {
        name: "SQL & Databases Explorer",
        icon: "🗄️",
        status: "ACTIVE",
        description: "Consola de bases de datos integrada para interactuar con tus datos en tiempo real.",
        meta: "Postgres/SQLite ready"
      }
    ];
  } else { // terminal CLI
    return [
      {
        name: "Oh My Zsh",
        icon: "🐚",
        status: "ACTIVE",
        description: "Framework premium para administrar la configuración de tu terminal interactiva.",
        meta: "Tema: spaceship"
      },
      {
        name: "zsh-autosuggestions",
        icon: "💡",
        status: "ACTIVE",
        description: "Sugerencias rápidas basadas en el historial de comandos ejecutados en el workspace.",
        meta: "Activo"
      },
      {
        name: "SSH Keyring Signer",
        icon: "🔑",
        status: isLinked ? "ACTIVE" : "NOT_LINKED",
        description: "Firma digitalmente commits de git mediante tu clave privada de SSH local.",
        meta: isLinked ? `Clave: ${conn.sshKeyName || "id_ed25519"}` : "Sin Clave"
      }
    ];
  }
};
