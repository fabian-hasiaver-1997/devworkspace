import { Server as SocketIOServer } from "socket.io";
import { setSlackSocketServer } from "./eventHandler";
import { startSlackSocketMode, getSocketModeStatus, stopSlackSocketMode } from "./socketMode";
import { testSlackAuth } from "./slackClient";
import { listSlackChannels, listSlackUsers, getSlackStatus } from "./channelService";
import {
  sendSlackMessage,
  fetchSlackHistory,
  editSlackMessage,
  deleteSlackMessage,
  addSlackReaction,
  removeSlackReaction,
} from "./messageService";

export * from "./slackClient";
export * from "./socketMode";
export * from "./eventHandler";
export * from "./channelService";
export * from "./messageService";

/**
 * Initialize Slack Integration with Socket.io and Socket Mode
 */
export async function initSlackService(io: SocketIOServer) {
  console.log("🚀 Initializing Slack Integration Service...");

  // Register SocketIOServer for event broadcasts
  setSlackSocketServer(io);

  // Configure Socket.io real-time listeners for Slack Chat
  io.on("connection", (socket) => {
    console.log(`[Socket.io] Client connected: ${socket.id}`);

    // Client typing indicator
    socket.on("slack:typing", (data: { channelId: string; username: string }) => {
      socket.broadcast.emit("slack:user_typing", data);
    });

    // Send message via Socket.io
    socket.on(
      "slack:send_message",
      async (
        payload: { channelId: string; text: string; threadTs?: string },
        callback?: (res: any) => void
      ) => {
        const result = await sendSlackMessage({
          channelId: payload.channelId,
          text: payload.text,
          threadTs: payload.threadTs,
        });

        if (result.success && result.message) {
          // Broadcast to all clients
          io.emit("slack:message_received", result.message);
        }

        if (callback) callback(result);
      }
    );

    socket.on("disconnect", () => {
      console.log(`[Socket.io] Client disconnected: ${socket.id}`);
    });
  });

  // Attempt to start Slack Socket Mode if tokens are present
  const socketModeRes = await startSlackSocketMode();
  if (socketModeRes.success) {
    console.log("✅ [Slack Integration] Socket Mode active and listening for Slack events.");
  } else {
    console.log(`ℹ️ [Slack Integration] Socket Mode notice: ${socketModeRes.message}`);
  }
}
