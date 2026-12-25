"use strict";

const path = require("node:path");
const { pathToFileURL } = require("node:url");
const { app, BrowserWindow, ipcMain, shell } = require("electron");

const isDev = !app.isPackaged;
const devUrl = process.env.HYDRA_ELECTRON_DEV_URL || "http://127.0.0.1:5180";
const rendererFile = path.resolve(__dirname, "..", "web", "dist", "index.html");
const rendererFileUrl = pathToFileURL(rendererFile).toString();
const trustedPopupHosts = new Set([
  "auth.hydralauncher.gg",
  "checkout.hydralauncher.gg"
]);

let mainWindow;

function isRendererUrl(rawUrl) {
  try {
    const candidate = new URL(rawUrl);
    if (isDev) return candidate.origin === new URL(devUrl).origin;
    return candidate.protocol === "file:" &&
      candidate.pathname === new URL(rendererFileUrl).pathname;
  } catch {
    return false;
  }
}

function isTrustedAuthUrl(rawUrl) {
  try {
    const candidate = new URL(rawUrl);
    return candidate.protocol === "https:" && trustedPopupHosts.has(candidate.hostname);
  } catch {
    return false;
  }
}

function openExternalHttps(rawUrl) {
  try {
    const candidate = new URL(rawUrl);
    if (candidate.protocol !== "https:") return;
    void shell.openExternal(candidate.toString());
  } catch {
    // Invalid or non-HTTPS URLs are deliberately ignored.
  }
}

function secureWebContents(window) {
  window.webContents.setWindowOpenHandler(({ url }) => {
    if (isRendererUrl(url) || isTrustedAuthUrl(url)) {
      return {
        action: "allow",
        overrideBrowserWindowOptions: {
          width: 900,
          height: 720,
          minWidth: 480,
          minHeight: 560,
          autoHideMenuBar: true,
          webPreferences: {
            preload: path.join(__dirname, "preload.cjs"),
            contextIsolation: true,
            nodeIntegration: false,
            sandbox: true,
            webviewTag: false
          }
        }
      };
    }

    openExternalHttps(url);
    return { action: "deny" };
  });

  window.webContents.on("will-navigate", (event, destination) => {
    if (isRendererUrl(destination) || isTrustedAuthUrl(destination)) return;
    event.preventDefault();
    openExternalHttps(destination);
  });

  window.webContents.on("will-attach-webview", (event) => {
    event.preventDefault();
  });
}

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1440,
    height: 900,
    minWidth: 1000,
    minHeight: 650,
    backgroundColor: "#121212",
    autoHideMenuBar: true,
    show: false,
    webPreferences: {
      preload: path.join(__dirname, "preload.cjs"),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      webviewTag: false
    }
  });

  secureWebContents(mainWindow);
  mainWindow.once("ready-to-show", () => mainWindow.show());
  mainWindow.on("closed", () => {
    mainWindow = null;
  });

  if (isDev) {
    void mainWindow.loadURL(devUrl);
    mainWindow.webContents.openDevTools({ mode: "detach" });
  } else {
    void mainWindow.loadFile(rendererFile);
  }

  return mainWindow;
}

ipcMain.handle("hydra:get-version", () => app.getVersion());

ipcMain.handle("hydra:open-external", async (_event, rawUrl) => {
  if (typeof rawUrl !== "string") return false;
  try {
    const candidate = new URL(rawUrl);
    if (candidate.protocol !== "https:") return false;
    await shell.openExternal(candidate.toString());
    return true;
  } catch {
    return false;
  }
});

if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on("second-instance", () => {
    if (!mainWindow) return;
    if (mainWindow.isMinimized()) mainWindow.restore();
    mainWindow.focus();
  });

  app.whenReady().then(() => {
    createWindow();
    app.on("activate", () => {
      if (BrowserWindow.getAllWindows().length === 0) createWindow();
    });
  });

  app.on("window-all-closed", () => {
    if (process.platform !== "darwin") app.quit();
  });
}
