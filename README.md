# 💻 DevWorkspace Automator v0.01.10

**DevWorkspace Automator v0.01.10** es una plataforma integral de gestión de desarrollo, automatización de flujos de trabajo e integración bidireccional diseñada para sincronizar tableros Kanban de **Trello**, repositorios de **GitHub / GitLab** y entornos virtuales de desarrollo en tiempo real.

El sistema permite a los **Líderes de Proyecto** gestionar desarrolladores, supervisar flujos de trabajo y mapear dinámicamente sus tableros; mientras que los **Desarrolladores** disponen de un completo entorno virtual con un **IDE/Editor interactivo**, **Asistente de Inteligencia Artificial** y **Terminal/Consola de comandos Git** para trabajar directamente en las tareas asignadas y sincronizar progresos en tiempo real.

---

## 🚀 Arquitectura y Componentes Clave

### 1. Panel del Líder de Proyecto (Leader Dashboard)
* **Control de Credenciales e Integraciones:** Control unificado para las APIs de Trello, GitHub, GitLab, Slack y credenciales de correo.
* **Mapeador Dinámico de Columnas Trello:** Consulta y asignación dinámica de columnas (To Do, In Progress, Done).
* **Gestión y Moderación de Desarrolladores:** Aprobación/rechazo de solicitudes con notificaciones automáticas.
* **Historial de Auditoría y Logs:** Registro exhaustivo en tiempo real de commits, pushes, cambios de estado y actividad del equipo.

### 2. Panel del Desarrollador (Worker Dashboard)
* **Entorno IDE Virtual Sincronizado:** Entorno aislado de código con visor de estructura, edición con resaltado de sintaxis y asistente de IA.
* **Terminal / Consola Git Integrada:** Soporte para comandos `git status`, `git add`, `git commit`, `git log`, `git push`, `node`, `npm` y utilidades de consola.
* **Sincronización Automática Trello-Git:** Al ejecutar un `git push` en la terminal virtual, la tarjeta asignada en Trello se traslada de columna de forma automática.
* **Preferencia de IDE Local:** Soporte para vincular configuraciones con VS Code, Cursor o WebStorm.

---

## ⚙️ Certificación de Calidad v0.01.10

### 🛡️ Resiliencia y Alta Disponibilidad
* **Soporte de Almacenamiento Híbrido (MySQL / Local JSON / SQLite):** Detección inteligente de conectividad a base de datos. En entornos donde no hay un servidor MySQL externo activo, el motor commuta suavemente al modo de almacenamiento local seguro sin interrumpir la operación.
* **Integración Opcional de Slack:** El servicio de escucha de Slack en modo Socket valida proactivamente el formato de token (`xapp-`). Si no está configurado o no se provee un token válido de aplicación, deshabilita el servicio de forma silenciosa garantizando la operación 100% fluida de los tableros y del sistema.
* **API de Gemini con Fallback Automático:** Ante límites de cuota (HTTP 429), la capa de IA realiza migración transparente en caliente entre modelos de Gemini y fallback local estructurado.

---

## 🛠️ Instalación e Inicio Rápido

```bash
# 1. Clonar el repositorio
git clone <URL_DEL_REPOSOTORIO>
cd devworkspace

# 2. Instalar dependencias
npm install

# 3. Iniciar el entorno de desarrollo
npm run dev

# 4. Compilar para producción
npm run build

# 5. Iniciar servidor compilado
npm start
```

---

## 📖 Flujo de Operación Extremo a Extremo (E2E)

1. **Registro del Programador:** Registro inicial desde el formulario web.
2. **Moderación:** El Líder aprueba la cuenta del desarrollador desde el panel administrativo.
3. **Mapeo de Trello:** El Líder conecta la API Key, Token y Board ID de Trello, seleccionando las columnas activas.
4. **Desarrollo:** El programador selecciona su tarjeta en el IDE Virtual, programa la solución, prueba con `node` en la terminal integrada y ejecuta `git push`.
5. **Cierre de Tarea:** La plataforma detecta la subida de código y mueve automáticamente la tarjeta en Trello a la columna **Done**.

---
*DevWorkspace v0.01.10 - Certificación de Calidad Aprobada para Producción.* 🚀

