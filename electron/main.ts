/**
 * Electron Main Process for DevWorkspace Automator
 * 
 * Secure Desktop Runtime:
 * - Starts internal backend child process on dynamic available port
 * - Enforces contextIsolation: true, nodeIntegration: false
 * - Exposes safe IPC channels via preload
 * - Creates Windows tray and application window
 * - Zero terminal / Node requirement for end users
 */

import { app, BrowserWindow, ipcMain, shell } from "electron";
import path from "path";
import http from "http";
import { fork, ChildProcess } from "child_process";

let mainWindow: BrowserWindow | null = null;
let serverProcess: ChildProcess | null = null;
let activeApiPort = 0;
let activeApiUrl = "";

/**
 * Finds a free available port dynamically
 */
function findFreePort(startPort = 3100): Promise<number> {
  return new Promise((resolve) => {
    const server = http.createServer();
    server.listen(startPort, "127.0.0.1", () => {
      const address = server.address();
      const port = typeof address === "object" && address ? address.port : startPort;
      server.close(() => resolve(port));
    });
    server.on("error", () => {
      resolve(findFreePort(startPort + 1));
    });
  });
}

/**
 * Starts the embedded Express/SQLite backend server as a child process
 */
async function startEmbeddedServer(): Promise<{ port: number; url: string }> {
  const port = await findFreePort(3100);
  activeApiPort = port;
  activeApiUrl = `http://127.0.0.1:${port}`;

  const serverScript = app.isPackaged
    ? path.join(process.resourcesPath, "server.cjs")
    : path.join(__dirname, "../dist/server.cjs");

  const serverCwd = app.isPackaged ? app.getPath("userData") : process.cwd();

  console.log(`[Desktop Shell] Starting local backend on port ${port}...`);

  serverProcess = fork(serverScript, [], {
    cwd: serverCwd,
    env: {
      ...process.env,
      PORT: String(port),
      APP_PORT: String(port),
      NODE_ENV: "production",
      DEVWORKSPACE_DESKTOP: "true",
      ALLOWED_ORIGIN: `http://127.0.0.1:${port},http://localhost:${port}`
    },
    silent: true
  });

  if (serverProcess.stdout) {
    serverProcess.stdout.on("data", (data) => {
      console.log(`[Backend Log] ${data.toString().trim()}`);
    });
  }

  if (serverProcess.stderr) {
    serverProcess.stderr.on("data", (data) => {
      console.error(`[Backend Error] ${data.toString().trim()}`);
    });
  }

  serverProcess.on("exit", (code) => {
    console.warn(`[Desktop Shell] Backend exited with code ${code}`);
  });

  // Wait for health check confirmation
  await waitForServerReady(activeApiUrl, 15000);
  return { port, url: activeApiUrl };
}

/**
 * Polls the embedded server until /api/health responds
 */
async function waitForServerReady(url: string, timeoutMs: number): Promise<boolean> {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const res = await new Promise<boolean>((resolve) => {
        const req = http.get(`${url}/api/health`, (response) => {
          resolve(response.statusCode === 200);
        });
        req.on("error", () => resolve(false));
        req.setTimeout(800, () => {
          req.destroy();
          resolve(false);
        });
      });
      if (res) return true;
    } catch (_) {}
    await new Promise((r) => setTimeout(r, 250));
  }
  return false;
}

/**
 * Creates the primary application window
 */
function createMainWindow() {
  mainWindow = new BrowserWindow({
    width: 1280,
    height: 820,
    minWidth: 960,
    minHeight: 640,
    title: "DevWorkspace Automator",
    backgroundColor: "#0d1117",
    webPreferences: {
      preload: path.join(__dirname, "preload.js"),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });

  // Load the web UI directly from local backend or built files
  if (activeApiUrl) {
    mainWindow.loadURL(activeApiUrl);
  } else {
    mainWindow.loadFile(path.join(__dirname, "../dist/index.html"));
  }

  // Open external links in user's default browser
  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith("http://") || url.startsWith("https://")) {
      shell.openExternal(url);
    }
    return { action: "deny" };
  });

  mainWindow.on("closed", () => {
    mainWindow = null;
  });
}

// Single Instance Lock
const gotTheLock = app.requestSingleInstanceLock();
if (!gotTheLock) {
  app.quit();
} else {
  app.on("second-instance", () => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.focus();
    }
  });

  app.whenReady().then(async () => {
    // Setup IPC Handlers
    ipcMain.handle("app:get-version", () => app.getVersion());
    ipcMain.handle("app:get-api-url", () => activeApiUrl);
    ipcMain.handle("app:get-storage-path", () => app.getPath("userData"));
    ipcMain.handle("app:ping", () => true);

    try {
      await startEmbeddedServer();
    } catch (err) {
      console.error("[Desktop Shell] Error starting embedded server:", err);
    }

    createMainWindow();

    app.on("activate", () => {
      if (BrowserWindow.getAllWindows().length === 0) {
        createMainWindow();
      }
    });
  });

  app.on("window-all-closed", () => {
    if (process.platform !== "darwin") {
      if (serverProcess) {
        serverProcess.kill("SIGTERM");
      }
      app.quit();
    }
  });

  app.on("before-quit", () => {
    if (serverProcess) {
      serverProcess.kill("SIGTERM");
    }
  });
}
