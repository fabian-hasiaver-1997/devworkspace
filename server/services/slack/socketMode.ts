import { SocketModeClient } from "@slack/socket-mode";
import { config } from "../../config";
import { handleSlackEvent } from "./eventHandler";

let socketModeClient: SocketModeClient | null = null;
let currentAppToken: string = "";
let isConnected = false;
let lastError: string | null = null;

/**
 * Initialize and start the Slack Socket Mode client
 */
export async function startSlackSocketMode(customAppToken?: string): Promise<{
  success: boolean;
  message: string;
}> {
  const appToken = customAppToken || process.env.SLACK_APP_TOKEN || config.slack.appToken;

  if (!appToken) {
    console.log("[SlackSocketMode] No SLACK_APP_TOKEN provided. Socket Mode listener disabled.");
    return {
      success: false,
      message: "No SLACK_APP_TOKEN provided in env or config.",
    };
  }

  if (!appToken.startsWith("xapp-")) {
    console.log("[SlackSocketMode] SLACK_APP_TOKEN must start with 'xapp-' (App-Level Token). Socket Mode listener disabled.");
    return {
      success: false,
      message: "SLACK_APP_TOKEN must start with 'xapp-' (App-Level Token). Socket Mode listener disabled.",
    };
  }

  // If already connected with the same token, don't restart
  if (socketModeClient && currentAppToken === appToken && isConnected) {
    return {
      success: true,
      message: "Slack Socket Mode is already connected and active.",
    };
  }

  // Disconnect previous client if running with different token
  if (socketModeClient) {
    try {
      await socketModeClient.disconnect();
    } catch (e) {
      // ignore disconnect errors
    }
    socketModeClient = null;
  }

  currentAppToken = appToken;

  try {
    socketModeClient = new SocketModeClient({ appToken });

    socketModeClient.on("connecting", () => {
      console.log("[SlackSocketMode] Connecting to Slack Socket Mode...");
    });

    socketModeClient.on("connected", () => {
      isConnected = true;
      lastError = null;
      console.log("⚡ [SlackSocketMode] Connected successfully to Slack Socket Mode!");
    });

    socketModeClient.on("reconnecting", () => {
      console.warn("⚠️ [SlackSocketMode] Reconnecting to Slack Socket Mode...");
    });

    socketModeClient.on("disconnected", () => {
      isConnected = false;
      console.warn("⚠️ [SlackSocketMode] Disconnected from Slack Socket Mode.");
    });

    socketModeClient.on("error", (error) => {
      lastError = error?.message || "Unknown Socket Mode error";
      console.error("[SlackSocketMode] Connection error:", lastError);
    });

    socketModeClient.on("unable_to_connect", (error) => {
      isConnected = false;
      lastError = error?.message || "Unable to connect to Slack Socket Mode";
      console.error("[SlackSocketMode] Unable to connect:", lastError);
    });

    // Listen to generic events forwarded via Socket Mode WebSocket connection
    socketModeClient.on("slack_event", async ({ ack, body, event }) => {
      // Always acknowledge event promptly to avoid duplicate retries from Slack
      await ack();

      if (event) {
        await handleSlackEvent(event);
      }
    });

    // Start WebSocket connection
    await socketModeClient.start();

    return {
      success: true,
      message: "Slack Socket Mode started successfully.",
    };
  } catch (err: any) {
    isConnected = false;
    lastError = err?.message || "Failed to start Socket Mode";
    console.error("[SlackSocketMode] Exception during startup:", lastError);
    return {
      success: false,
      message: lastError,
    };
  }
}

/**
 * Get current Socket Mode connection status
 */
export function getSocketModeStatus() {
  return {
    isConnected,
    lastError,
    appTokenConfigured: !!(process.env.SLACK_APP_TOKEN || config.slack.appToken),
  };
}

/**
 * Stop Socket Mode
 */
export async function stopSlackSocketMode() {
  if (socketModeClient) {
    try {
      await socketModeClient.disconnect();
    } catch (e) {
      // ignore
    }
    socketModeClient = null;
    isConnected = false;
  }
}
