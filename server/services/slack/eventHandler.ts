import { Server as SocketIOServer } from "socket.io";
import { formatSlackMessage } from "./messageService";
import { getSlackUserInfo } from "./channelService";

let socketServer: SocketIOServer | null = null;

export function setSlackSocketServer(io: SocketIOServer) {
  socketServer = io;
}

export function getSlackSocketServer(): SocketIOServer | null {
  return socketServer;
}

/**
 * Handle incoming Slack events from Socket Mode / Events API
 */
export async function handleSlackEvent(event: any) {
  if (!socketServer) {
    console.warn("[SlackEventHandler] Socket.io server not attached yet. Event skipped.");
    return;
  }

  const eventType = event.type || event.subtype;
  console.log(`[SlackEventHandler] Processing event: ${eventType}`, event);

  try {
    switch (event.type) {
      case "message":
        await handleMessageEvent(event);
        break;

      case "reaction_added":
        handleReactionEvent(event, "added");
        break;

      case "reaction_removed":
        handleReactionEvent(event, "removed");
        break;

      case "member_joined_channel":
      case "member_left_channel":
        handleChannelMembershipEvent(event);
        break;

      case "app_mention":
        await handleAppMentionEvent(event);
        break;

      default:
        console.log(`[SlackEventHandler] Unhandled Slack event type: ${event.type}`);
        break;
    }
  } catch (err: any) {
    console.error("[SlackEventHandler] Error handling event:", err?.message || err);
  }
}

/**
 * Handle message, message_changed, message_deleted
 */
async function handleMessageEvent(event: any) {
  if (!socketServer) return;

  const channelId = event.channel;

  // Case 1: Message deleted
  if (event.subtype === "message_deleted") {
    const deletedTs = event.deleted_ts || event.previous_message?.ts;
    socketServer.emit("slack:message_deleted", {
      channelId,
      ts: deletedTs,
    });
    return;
  }

  // Case 2: Message edited
  if (event.subtype === "message_changed" && event.message) {
    const formatted = await formatSlackMessage(event.message, channelId);
    socketServer.emit("slack:message_edited", formatted);
    return;
  }

  // Case 3: Regular new message or thread reply
  if (!event.subtype || event.subtype === "bot_message" || event.subtype === "file_share") {
    const formatted = await formatSlackMessage(event, channelId);
    socketServer.emit("slack:message_received", formatted);
  }
}

/**
 * Handle reaction_added and reaction_removed
 */
function handleReactionEvent(event: any, action: "added" | "removed") {
  if (!socketServer) return;

  const payload = {
    channelId: event.item?.channel || event.channel,
    ts: event.item?.ts || event.ts,
    emoji: event.reaction,
    userId: event.user,
    action,
  };

  socketServer.emit(`slack:reaction_${action}`, payload);
}

/**
 * Handle member_joined_channel and member_left_channel
 */
async function handleChannelMembershipEvent(event: any) {
  if (!socketServer) return;

  const userInfo = await getSlackUserInfo(event.user);
  socketServer.emit("slack:channel_membership_changed", {
    type: event.type,
    channelId: event.channel,
    user: userInfo || { id: event.user, name: "Usuario" },
  });
}

/**
 * Handle app_mention
 */
async function handleAppMentionEvent(event: any) {
  if (!socketServer) return;

  const formatted = await formatSlackMessage(event, event.channel);
  socketServer.emit("slack:app_mention", formatted);
}
