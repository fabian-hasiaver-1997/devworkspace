# 💻 DevWorkspace Automator

**DevWorkspace Automator** es una plataforma integral de gestión de desarrollo, automatización de flujos de trabajo e integración bidireccional diseñada para sincronizar tableros Kanban de **Trello**, repositorios de **GitHub / GitLab** y entornos virtuales de desarrollo en tiempo real.

El sistema cuenta con una arquitectura desacoplada de dos capas que permite el despliegue inmediato con cero configuración externa inicial, garantizando que el **Project Leader** pueda iniciar la plataforma de forma autónoma y posteriormente configurar el motor de base de datos definitivo.

---

## 🏛️ Arquitectura Desacoplada de Dos Capas

La plataforma separa estrictamente la **Identidad y Autenticación** de la **Persistencia de Datos de la Aplicación**:

```
 ┌────────────────────────────────────────────────────────┐
 │                   DEVWORKSPACE AUTOMATOR               │
 └───────────────────────────┬────────────────────────────┘
                             │
            ┌────────────────┴────────────────┐
            ▼                                 ▼
 ┌──────────────────────┐          ┌──────────────────────┐
 │    IDENTITY LAYER    │          │   APPLICATION DATA   │
 │   (Identidad/Auth)   │          │   (Tareas, Ramas...) │
 ├──────────────────────┤          ├──────────────────────┤
 │ • SQLite Local       │          │ • SQLite Local       │
 │ • Backup JSON        │          │ • MySQL / MariaDB    │
 │ • BCrypt + JWT       │          │ • PostgreSQL         │
 │ • Brute-force Lock   │          │ • Dialect Migrations │
 └──────────────────────┘          └──────────────────────┘
```

### 1. Capa de Identidad (`Identity Layer`)
* **Independencia Total**: Utiliza un motor SQLite local aislado con réplica de respaldo (`identity-sqlite.db` y `identity-users.json`).
* **Disponibilidad Ininterrumpida**: Permite el inicio de sesión y la autenticación incluso si la base de datos externa de la aplicación pierde conectividad o no ha sido configurada.
* **Seguridad Criptográfica**: Hashing de contraseñas mediante **BCrypt** (10 rondas de salt) y tokens **JWT** firmados.
* **Protección contra Fuerza Bruta**: Bloqueo temporal automático de 15 minutos tras 5 intentos fallidos consecutivos por cuenta.
* **Preservación en Migraciones**: Al cambiar el motor de la base de datos de aplicación, las cuentas, contraseñas e identificadores de usuario (`userId`) permanecen intactos.

### 2. Capa de Datos de Aplicación (`Application Data Layer`)
* **Compatibilidad Multi-Motor**: Adaptadores agnósticos para **SQLite**, **MySQL** y **PostgreSQL**.
* **Migración en Caliente**: El Project Leader puede probar y conmutar de motor en cualquier momento desde el panel de control o el asistente.
* **Gestión de Entidades**: Aloja tareas, branches virtuales, logs de auditoría, configuración de tableros Trello y mensajes de equipo.

---

## 🔒 Control de Acceso y Roles (RBAC)

La plataforma aplica políticas de autorización basadas en roles:

| Rol | Permisos y Capacidades |
| :--- | :--- |
| **`PROJECT_LEADER`** | • Configuración y migración de bases de datos (`ApplicationStore`)<br>• Conexión de APIs (GitHub, GitLab, Trello, Slack)<br>• Aprobación y revocación de desarrolladores<br>• Mapeo dinámico de columnas de Trello<br>• Acceso a métricas globales y logs de auditoría |
| **`DEVELOPER`** | • Acceso al IDE virtual y terminal Git integrada<br>• Lectura y actualización de tareas asignadas<br>• Creación de ramas virtuales y ejecución de `git push`<br>• Asistente de inteligencia artificial (Gemini) para asistencia de código |

---

## 🚀 Flujo de Arranque Inicial (Bootstrap)

1. **Detección Automática**: Al iniciar el servidor por primera vez, el sistema detecta si existe un Project Leader.
2. **Creación del Project Leader**: El primer usuario se registra sin necesidad de base de datos externa.
3. **Mecanismo Bootstrap Lock**: Una vez creado el primer líder, el endpoint de bootstrap se sella criptográficamente para impedir suplantaciones o registros duplicados de líderes.
4. **Configuración de Persistencia**: El Project Leader selecciona el motor de datos deseado (SQLite local, MySQL o PostgreSQL).
5. **Listo para Operar**: El sistema queda 100% funcional y listo para recibir desarrolladores.

---

## 🖥️ Módulos Principales

### 1. Panel del Líder de Proyecto (Leader Zone)
* **Gestión de Integraciones**: Credenciales para GitHub (Token, Owner, Repo), Trello (API Key, Token, Board ID, List IDs) y Slack.
* **Mapeador de Tableros Trello**: Selección dinámica de columnas `To Do`, `In Progress` y `Done`.
* **Aprobación de Desarrolladores**: Panel para revisar solicitudes de registro de programadores con envío de correos de confirmación.
* **Auditoría en Tiempo Real**: Registro de eventos de seguridad, inicios de sesión, cambios de configuración y commits.

### 2. Panel del Desarrollador (Developer Zone)
* **IDE Virtual Integrado**: Editor de código con estructura de archivos, sintaxis destacada y visor de cambios.
* **Terminal Git Interactiva**: Simulación completa de comandos:
  ```bash
  git status
  git add .
  git commit -m "Implementando funcionalidad"
  git push origin feature/nueva-tarea
  ```
* **Automatización Git-Trello (AutoFlow)**: Al ejecutar un `git push` en la terminal, la tarjeta correspondiente en Trello se mueve automáticamente de columna.
* **Asistente de IA (Gemini)**: Soporte interactivo para generación de código, depuración y refactorización.

### 3. Centro de Comunicaciones
* **Integración con Slack**: Notificaciones de actividad mediante webhooks o modo socket.
* **Bandeja de Salida de Correo (Outbox Audit)**: Registro de notificaciones de bienvenida, aprobaciones y recuperación de contraseñas.

---

## ⚙️ Requisitos del Sistema

* **Node.js**: v18.0.0 o superior (compatible con v20+)
* **NPM**: v9.0.0 o superior
* **(Opcional)**: Servidor MySQL 8.0+ o PostgreSQL 14+ si se desea utilizar una base de datos externa en lugar de SQLite local.

---

## 🛠️ Instalación y Puesta en Marcha

### 1. Clonar el repositorio
```bash
git clone <URL_DEL_REPOSITORIO>
cd devworkspace
```

### 2. Instalar dependencias
```bash
npm install
```

### 3. Configurar variables de entorno (Opcional)
Crea un archivo `.env` basado en `.env.example` si deseas preconfigurar claves de API:
```env
PORT=3000
GEMINI_API_KEY=tu_api_key_de_gemini
JWT_SECRET=tu_clave_secreta_jwt
```

### 4. Iniciar en modo desarrollo
```bash
npm run dev
```
El servidor estará accesible en `http://localhost:3000`.

### 5. Compilación y ejecución en producción
```bash
# Compilar frontend y bundle de servidor
npm run build

# Iniciar servidor optimizado
npm start
```

---

## 🧪 Pruebas Automatizadas

La plataforma incluye una suite completa de pruebas unitarias y de integración que valida los 10 escenarios de arquitectura:

```bash
npm test
```

### Escenarios Verificados:
1. **Instalación Limpia**: Funcionamiento autónomo de la capa de identidad con SQLite local.
2. **Configuración de SQLite**: Creación y validación de tablas de aplicación en SQLite.
3. **Adaptador MySQL**: Instanciación y compatibilidad del adaptador MySQL.
4. **Adaptador PostgreSQL**: Instanciación y compatibilidad del adaptador PostgreSQL.
5. **Aislamiento de Fallos**: El fallo o desconexión de la base de datos de aplicación no afecta la identidad ni el login.
6. **Migración Sin Pérdida**: Preservación de `userId` y hashes de contraseña durante el cambio de base de datos.
7. **Protección contra Fuerza Bruta**: Bloqueo tras 5 intentos fallidos consecutivos.
8. **Control RBAC**: Restricción de acciones administrativas exclusivas del Project Leader.
9. **Bootstrap Lock**: Rechazo estricto de intentos de crear un segundo líder inicial.
10. **Monitoreo `/api/health`**: Diagnóstico detallado por capas de software.

---

## 📡 API REST - Endpoints Principales

### Diagnóstico e Inicialización
* `GET /api/health` — Estado de salud por capas (Identidad, Base de Datos de Aplicación, Bootstrap).
* `GET /api/bootstrap/status` — Estado del proceso de configuración inicial.
* `POST /api/bootstrap/create-leader` — Registro del Project Leader inicial.
* `POST /api/bootstrap/configure-storage` — Configuración del motor de datos de la aplicación.

### Autenticación e Identidad
* `POST /api/auth/login` — Inicio de sesión unificado con verificación de políticas.
* `POST /api/auth/forgot-password` — Solicitud de código de recuperación.
* `POST /api/auth/reset-password` — Restablecimiento de contraseña con token verificado.
* `POST /api/register/developer` — Registro de desarrolladores con solicitud de aprobación.

### Configuración y Estado
* `GET /api/state` — Estado global de la aplicación, tareas, repositorios y miembros.
* `POST /api/config` — Actualización de credenciales de GitHub, Trello y líderes.
* `POST /api/config/db` — Configuración y prueba de conexión de la base de datos de aplicación.
* `POST /api/config/db/migrate` — Ejecución de migración de datos entre motores.

---

## 📁 Estructura del Proyecto

```
├── server.ts                             # Servidor Express principal y enrutador de APIs
├── server/
│   ├── identity/                         # CAPA DE IDENTIDAD INDEPENDIENTE
│   │   ├── types.ts                      # Tipos, roles y normalización de usuarios
│   │   ├── IdentityStore.ts              # Interfaz abstracta del almacén de identidad
│   │   ├── LocalIdentityStore.ts         # Implementación SQLite local + respaldo JSON
│   │   ├── IdentityService.ts            # Servicio de gestión de usuarios
│   │   ├── AuthenticationService.ts      # BCrypt, JWT y protección contra fuerza bruta
│   │   └── AuthorizationService.ts       # Reglas y políticas de acceso RBAC
│   ├── application/                      # CAPA DE DATOS DE LA APLICACIÓN
│   │   └── ApplicationStore.ts           # Almacén de entidades y conector de adaptadores
│   ├── database/
│   │   ├── DatabaseAdapter.ts            # Interfaz genérica de adaptadores de BD
│   │   ├── DatabaseManager.ts            # Gestor de conexiones y pool de motores
│   │   ├── drivers/                      # Adaptadores (SQLite, MySQL, Postgres)
│   │   ├── migrations/                   # Motor de migraciones agnóstico
│   │   └── repositories/                 # Repositorios (Tasks, Workers, Config, Audit...)
│   ├── middleware/
│   │   └── authMiddleware.ts             # Validación de JWT y verificación de roles
│   ├── services/
│   │   ├── bootstrapService.ts           # Orquestador del arranque inicial
│   │   ├── developerRegistrationService.ts # Gestión y aprobación de desarrolladores
│   │   ├── emailService.ts               # Notificaciones y bandeja de salida
│   │   └── securityService.ts            # Registro de auditoría y saneamiento
│   └── tests/
│       └── runTests.ts                   # Suite de pruebas automatizadas (10 escenarios)
├── src/                                  # FRONTEND (React 18 + Vite + Tailwind CSS)
│   ├── App.tsx                           # Componente raíz y orquestador de vistas
│   ├── components/
│   │   ├── StartupScreen.tsx             # Pantalla de diagnóstico y arranque
│   │   ├── BootstrapWizard.tsx           # Asistente de configuración paso a paso
│   │   ├── Login.tsx                     # Formulario de inicio de sesión y recuperación
│   │   ├── LeaderDashboard.tsx           # Panel integral de administración del líder
│   │   ├── WorkerDashboard.tsx           # Entorno de trabajo para desarrolladores
│   │   ├── WorkspaceSim.tsx              # IDE virtual y terminal Git interactiva
│   │   └── SlackChat.tsx                 # Centro de mensajería y sincronización
│   ├── lib/
│   │   └── apiClient.ts                  # Cliente HTTP con manejo de tokens JWT
│   └── types.ts                          # Definiciones de tipos del cliente
└── package.json                          # Scripts y dependencias del proyecto
```

---

## 📄 Licencia

Este proyecto está distribuido bajo la licencia MIT. Consulta el archivo `LICENSE` para más detalles.
