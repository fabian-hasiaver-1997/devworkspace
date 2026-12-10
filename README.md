# 💻 DevWorkspace Automator

**DevWorkspace Automator** es una avanzada plataforma de automatización de flujos de trabajo e integración bidireccional diseñada para sincronizar tableros Kanban de **Trello**, repositorios de **GitHub/GitLab** y entornos virtuales de desarrollo.

El sistema permite que los **Líderes de Proyecto** gestionen desarrolladores, supervisen flujos de trabajo y mapeen de manera dinámica las columnas de sus tableros; mientras que los **Desarrolladores** disponen de un completo entorno virtual con un **IDE/Editor interactivo** y una **Terminal/Consola de comandos Git** para trabajar directamente en las tareas asignadas y subir sus progresos en tiempo real.

---

## 🚀 Arquitectura de la Plataforma

La aplicación se divide en dos grandes paneles adaptados a los roles operativos del equipo:

### 1. Panel del Líder de Proyecto (Leader Dashboard)
El centro de control administrativo desde donde se orquesta el equipo y las integraciones:
* **Mesa de Configuración y Credenciales:** Control unificado para las APIs de Trello, Tokens de GitHub o GitLab, conexión a base de datos y servidores de correo.
* **Mapeador Dinámico de Columnas:** Consulta las listas directamente desde la API oficial de Trello y permite asignar qué columnas del tablero actuarán como **Por Hacer (To Do)**, **En Progreso (In Progress)** y **Realizado (Done)**.
* **Gestor de Desarrolladores:** Panel interactivo para moderar las solicitudes de registro. Al aprobar un nuevo desarrollador, el sistema actualiza su estado en la base de datos y le envía un correo electrónico formal con un diseño HTML estilizado.
* **Historial de Logs y Actividades:** Registro militar de auditoría en tiempo real de todos los commits, push, cambios de estado y acciones del equipo.

### 2. Panel de Desarrollador (Worker Dashboard)
El espacio operativo del programador donde se automatizan los flujos de código:
* **Disponibilidad en Tiempo Real:** Selector rápido para indicar el estado del programador (Disponible, En Reunión o Fuera de Servicio).
* **Workspace / IDE y Terminal Integrados:** Al seleccionar una tarea asignada en Trello, el desarrollador cuenta con un entorno virtualizado completo (sin requerir software adicional) para programar la solución.
* **Preferencias del Entorno:** Sincronización personalizada de perfiles para IDEs populares como **VS Code**, **Cursor (AI Powered)** o **WebStorm**, vinculando cuentas, claves SSH, tokens de IA y perfiles de Git locales.

---

## ⚙️ Actualizaciones Recientes y Resiliencia de la API

Se han integrado mejoras críticas de robustez, tolerancia a fallos y optimización de visualización en la plataforma:

### 🛡️ Resiliencia Inteligente de la API de Gemini (Tolerancia a Cuotas y Errores 429)
* **Fallback Automático de Modelo:** Ante respuestas de límite de cuota agotada (`RESOURCE_EXHAUSTED` o código HTTP 429), la capa de integración de la IA en `server.ts` realiza una migración transparente en caliente del modelo de `gemini-3.5-flash` a `gemini-3.1-flash-lite`, reintentando la petición de forma instantánea.
* **Estrategia de Retroceso Exponencial (Exponential Backoff):** Si la API de Gemini experimenta alta demanda o indisponibilidad transitoria (errores HTTP 503), el middleware encola reintentos automáticos programados con tiempos de espera progresivos para no saturar el canal.
* **Generación de Reportes Locales de Emergencia:** Si las peticiones de asistencia ejecutiva de IA fallan persistentemente, el backend intercepta el error elegantemente y genera un diagnóstico ejecutivo en base a las métricas reales y dinámicas del proyecto. Esto se presenta en la interfaz con un aviso amigable y profesional, garantizando que el usuario nunca vea pantallas en blanco o bloqueos.

### 🖥️ Interfaz Responsiva de Alta Fidelidad (Desktop-First Precision)
* **Layout Adaptativo Fluido:** El panel administrativo (`LeaderDashboard.tsx`) ha sido actualizado a un sistema de rejilla flexible avanzado (`flex-col xl:flex-row gap-6 xl:gap-8`) que redistribuye los bloques laterales de alertas, asistentes de IA y paneles de Git de forma vertical en pantallas medianas/móviles y en bento-grids expansivas en resoluciones grandes (`xl`).
* **Protección de Desbordamientos (Word-Wrap):** El visualizador de notificaciones (`LeaderNotificationsZone.tsx`) ahora emplea técnicas CSS de Tailwind con la propiedad `whitespace-normal` y un control estricto de anchos mínimos (`min-w-0`), garantizando que la descripción detallada de actividades largas nunca empuje las columnas ni genere cortes tipográficos indeseados.

### 📊 Integración de Datos Nativos y Dinámicos
* **Validación en Tiempo Real:** Toda la información reflejada en los gráficos de cobertura de dominios, métricas de rendimiento, estados de los desarrolladores y alertas activas es consultada de forma dinámica de los repositorios de datos del servidor y del tablero de Trello activo, erradicando datos estáticos o quemados ("hardcoded").

---

## 🛠️ El Espacio de Trabajo del Desarrollador (The Developer Sandbox)

La funcionalidad estrella para el desarrollador es su entorno de trabajo interactivo que simula con alta fidelidad un ciclo completo de ingeniería de software local conectado a la nube:

### 📁 Explorador de Archivos e IDE Virtual
* **Estructura Virtual Completa:** Cada tarea asignada genera automáticamente un espacio de archivos inicializado con `README.md`, `src/index.js` y `package.json` personalizados según la información de la tarjeta de Trello.
* **Edición de Código Interactiva:** Un editor de código interactivo con números de línea y resaltado de sintaxis donde el desarrollador puede escribir o modificar la lógica del código.
* **Creación y Eliminación Dinámica:** Capacidad para añadir nuevos archivos al proyecto virtual (ej: `utils.js`, `database.ts`) y eliminar recursos obsoletos desde la interfaz del explorador.
* **Asistente de Código Inteligente (AI Assistant):** Un panel lateral con tecnología de inteligencia artificial que asiste al desarrollador en la generación, depuración y explicación de código basado en prompts nativos de la aplicación.

### 💻 Consola / Terminal Git Sincronizada
El panel incluye una terminal simulada interactiva que procesa de forma nativa una amplia variedad de comandos esenciales de desarrollo y Git:
* **Comandos de Sistema y Ejecución:**
  * `node <ruta>`: Ejecuta el código JavaScript modificado en el editor y muestra la salida real o los errores en consola.
  * `npm run test` / `npm start`: Simula flujos de prueba y compilación del entorno virtual.
  * `clear` / `cls`: Limpia la pantalla de la terminal.
* **Comandos Git Soportados:**
  * `git status`: Examina de forma visual qué archivos virtuales han sido modificados o añadidos.
  * `git add <archivo>` / `git add .`: Prepara los archivos (staging zone) para el commit.
  * `git commit -m "<mensaje>"`: Confirma los cambios locales guardando el historial de commits.
  * `git log`: Muestra con precisión el historial de confirmaciones, fechas, autores y mensajes.
  * `git branch`: Muestra la rama activa (inicializada automáticamente con el patrón `feature/trello-card-id`).
  * `git push origin <rama>`: Sube los commits virtuales al repositorio remoto.

### 🔄 Integración en Cascada (El Flujo de Push a Trello)
Cuando el desarrollador ejecuta un `git push` exitoso desde la terminal simulada (o a través del botón de acceso directo del IDE):
1. **Detección de Webhook:** La plataforma detecta la subida en la rama vinculada a la tarjeta.
2. **Movimiento Automático:** El sistema realiza un llamado automático a la API de Trello para mover físicamente la tarjeta de Trello real a la columna de **Realizado (Done)** o **En Progreso**.
3. **Auditoría e Historial:** Se guarda un log estructurado en el panel del Líder que documenta los cambios de archivos realizados por el desarrollador en el repositorio virtual.

---

## 📧 Servicio de Correos Nativos (Resolución Local y Modo Simulación)

La aplicación implementa un robusto servicio de notificaciones por correo electrónico diseñado para funcionar sin dependencia obligatoria de servicios de terceros ni configuraciones complejas que requieran verificación en 2 pasos de cuentas personales (como Google/Gmail):

### 1. Modo Simulación / Consola Local (Por Defecto)
Si no se configuran credenciales SMTP, el sistema activa automáticamente su **Modo Simulación Novedoso**:
* **Logs Estructurados:** El servidor procesa el envío del correo y lo imprime de manera elegante en los logs de la consola del backend con formato HTML y texto plano.
* **Buzón en Memoria (Buzón Virtual):** Los correos simulados quedan registrados en una lista interna del servidor. Los líderes de proyecto pueden visualizar los correos enviados en tiempo real directamente desde la interfaz web, lo que permite auditar el diseño y contenido de los correos de bienvenida de manera local.

### 2. Modo SMTP Real (Opcional)
Para habilitar envíos físicos de correo electrónico reales a direcciones de destinatarios (Outlook, servidores corporativos o cuentas SMTP personalizadas), configura las siguientes variables de entorno en el panel o archivo `.env.example`:

* `SMTP_HOST`: Dirección del servidor (ej: `smtp.mail.me.com` o `mail.corporativo.com`)
* `SMTP_PORT`: Puerto de conexión (`587` para STARTTLS o `465` para SSL)
* `SMTP_USER`: Nombre de usuario o cuenta de correo emisora
* `SMTP_PASSWORD`: Contraseña correspondiente (si usas cuentas corporativas o privadas sin autenticación moderna estricta)
* `SMTP_FROM`: Nombre para mostrar y dirección de salida

---

## 🛠️ Guía Paso a Paso para Obtener tus Credenciales

### 1. 🐙 Token de Acceso en GitHub (GitHub PAT)
1. Inicia sesión en tu cuenta de [GitHub](https://github.com).
2. Haz clic en tu foto de perfil superior derecha ➡️ **Settings** (Configuración).
3. En la barra lateral izquierda, baja y haz clic en **Developer Settings** (Ajustes de Desarrollador).
4. Selecciona **Personal access tokens** ➡️ **Tokens (classic)**.
5. Haz clic en el botón **Generate new token** y selecciona **Generate new token (classic)**.
6. Dale un nombre en *Note* (ej: `DevWorkspace`).
7. Selecciona las casillas de permisos necesarias:
   * **`repo`** (Acceso completo para crear ramas, modificar código y leer repositorios).
8. Haz clic en **Generate token** en la parte inferior.
9. Copia el token que inicia por `ghp_` y pégalo en el panel de Ajustes de la aplicación.

---

### 🦊 Token de Acceso en GitLab
1. Inicia sesión en tu cuenta de [GitLab](https://gitlab.com).
2. Haz clic en tu avatar superior izquierdo ➡️ **Preferences** ➡️ **Access Tokens** (Tokens de Acceso).
3. Haz clic en **Add new token** (Añadir nuevo token).
4. Ponle un nombre descriptivo (ej: `DevWorkspace`).
5. Marca los alcances (scopes):
   * **`api`** (Permite integraciones completas con repositorios)
   * **`write_repository`** (Permite subir ramas y hacer push de archivos)
6. Haz clic en **Create personal access token**.
7. Copia el token que inicia por `glpat-` y guárdalo en los Ajustes de GitLab en el panel.

---

### 📋 Credenciales de Trello (Key y Token)
1. Inicia sesión en tu cuenta de [Trello](https://trello.com).
2. Ve a la consola oficial para desarrolladores: [trello.com/app-key](https://trello.com/app-key).
3. Copia el código alfanumérico que aparece en **Personal Key** (esta es tu **API Key**).
4. En ese mismo sitio, verás un enlace llamado **"Token"** en la descripción. Haz clic en él.
5. Se abrirá una ventana de autorización externa de Trello. Desplázate hacia abajo y haz clic en **Allow** (Permitir).
6. Copia el código largo generado en la pantalla (este es tu **Token de Acceso**).
7. Para conseguir el **Board ID**, abre tu tablero de Trello en el navegador y copia el ID corto de la URL (ej: de `trello.com/b/XyZaB1c2/tablero-desarrollo` el ID es **`XyZaB1c2`**).

---

## 📖 Flujo de Operación de Extremo a Extremo (E2E)

Sigue estos simples pasos para probar todo el potencial de la aplicación:

1. **Registro:** El programador entra a la pestaña **Registro** y envía sus datos (Nombre, Especialidad, correo, usuario de Git y contraseña).
2. **Notificación:** El sistema simula en consola el correo enviado confirmando la creación de su cuenta en estado pendiente.
3. **Mapeo de Trello:** El líder inicia sesión, va a Ajustes, ingresa su API Key y Token de Trello, introduce su Board ID de Trello y pulsa **Consultar Listas**. Asigna interactivamente qué columna de Trello corresponde a "Por Hacer", "En Pregreso" y "Realizado".
4. **Aprobación:** El líder aprueba la solicitud de ingreso del programador en la pestaña de desarrolladores. Al hacerlo, se dispara en consola el correo oficial de activación de cuenta.
5. **Simulación de Rama y Código:** El programador inicia sesión con su cuenta aprobada, cambia su estado a "Disponible" y selecciona una tarea de Trello que tenga asignada.
6. **Programación y Push:** Abre el **IDE Virtual**, modifica los archivos que desee, corre el código con la consola simulada usando `node src/index.js`, prepara los cambios y hace un `git push` desde la terminal.
7. **Sincronización:** ¡Listo! Automáticamente, la tarjeta física de Trello se moverá de la lista original a la lista final de tareas finalizadas gracias al flujo integrado de la plataforma.

---

¡Optimiza tu ciclo de desarrollo y haz de tu flujo Git & Trello una experiencia completamente automatizada! 🚀
