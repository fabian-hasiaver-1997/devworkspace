import { getSlackWebClient } from "./slackClient";
import { getSlackUserInfo } from "./channelService";
import { SlackMessage, SlackReaction } from "../../../src/types";

/**
 * Format a raw Slack message object into our standardized SlackMessage type
 */
export async function formatSlackMessage(rawMsg: any, channelId: string, customToken?: string): Promise<SlackMessage> {
  const userId = rawMsg.user || rawMsg.bot_id || "USLACKBOT";
  let username = rawMsg.username || "Slack User";
  let userAvatar = "";

  if (rawMsg.user) {
    const userInfo = await getSlackUserInfo(rawMsg.user, customToken);
    if (userInfo) {
      username = userInfo.realName || userInfo.name;
      userAvatar = userInfo.avatarUrl || "";
    }
  }

  const reactions: SlackReaction[] = (rawMsg.reactions || []).map((r: any) => ({
    emoji: r.name,
    count: r.count,
    users: r.users || [],
  }));

  const createdAt = rawMsg.ts 
    ? new Date(parseFloat(rawMsg.ts) * 1000).toISOString()
    : new Date().toISOString();

  return {
    id: rawMsg.ts || `${Date.now()}`,
    channelId,
    userId,
    username,
    userAvatar,
    text: rawMsg.text || "",
    ts: rawMsg.ts || `${Date.now() / 1000}`,
    threadTs: rawMsg.thread_ts,
    replyCount: rawMsg.reply_count || 0,
    reactions,
    isEdited: !!rawMsg.edited,
    createdAt,
    isBot: !!rawMsg.bot_id || rawMsg.subtype === "bot_message",
  };
}

/**
 * Send a message to a Slack channel or thread
 */
export async function sendSlackMessage({
  channelId,
  text,
  threadTs,
  customToken,
}: {
  channelId: string;
  text: string;
  threadTs?: string;
  customToken?: string;
}): Promise<{ success: boolean; message?: SlackMessage; error?: string }> {
  const client = getSlackWebClient(customToken);
  if (!client) {
    return { success: false, error: "Slack client not configured" };
  }

  try {
    const res = await client.chat.postMessage({
      channel: channelId,
      text,
      thread_ts: threadTs,
    });

    if (res.ok && res.message) {
      const formatted = await formatSlackMessage(
        { ...res.message, ts: res.ts },
        channelId,
        customToken
      );
      return { success: true, message: formatted };
    }

    return { success: false, error: "Failed to post message to Slack" };
  } catch (err: any) {
    console.error("[SlackMessageService] Error posting message:", err?.message || err);
    return { success: false, error: err?.message || "Error postMessage" };
  }
}

/**
 * Fetch channel message history or thread replies
 */
export async function fetchSlackHistory({
  channelId,
  cursor,
  limit = 50,
  threadTs,
  customToken,
}: {
  channelId: string;
  cursor?: string;
  limit?: number;
  threadTs?: string;
  customToken?: string;
}): Promise<{ messages: SlackMessage[]; nextCursor?: string; hasMore: boolean }> {
  const client = getSlackWebClient(customToken);
  if (!client) {
    return { messages: [], hasMore: false };
  }

  try {
    let rawMessages: any[] = [];
    let nextCursor: string | undefined = undefined;
    let hasMore = false;

    if (threadTs) {
      // Fetch thread replies
      const res = await client.conversations.replies({
        channel: channelId,
        ts: threadTs,
        cursor,
        limit,
      });
      rawMessages = res.messages || [];
      nextCursor = res.response_metadata?.next_cursor;
      hasMore = !!res.has_more;
    } else {
      // Fetch channel messages
      const res = await client.conversations.history({
        channel: channelId,
        cursor,
        limit,
      });
      rawMessages = res.messages || [];
      nextCursor = res.response_metadata?.next_cursor;
      hasMore = !!res.has_more;
    }

    // Format all messages
    const messages = await Promise.all(
      rawMessages.map((m) => formatSlackMessage(m, channelId, customToken))
    );

    // Sort chronologically ascending
    messages.sort((a, b) => parseFloat(a.ts) - parseFloat(b.ts));

    return {
      messages,
      nextCursor,
      hasMore,
    };
  } catch (err: any) {
    console.error("[SlackMessageService] Error fetching history:", err?.message || err);
    return { messages: [], hasMore: false };
  }
}

/**
 * Edit an existing Slack message
 */
export async function editSlackMessage({
  channelId,
  ts,
  text,
  customToken,
}: {
  channelId: string;
  ts: string;
  text: string;
  customToken?: string;
}): Promise<{ success: boolean; error?: string }> {
  const client = getSlackWebClient(customToken);
  if (!client) return { success: false, error: "Slack client not configured" };

  try {
    await client.chat.update({
      channel: channelId,
      ts,
      text,
    });
    return { success: true };
  } catch (err: any) {
    console.error("[SlackMessageService] Error updating message:", err?.message || err);
    return { success: false, error: err?.message };
  }
}

/**
 * Delete a Slack message
 */
export async function deleteSlackMessage({
  channelId,
  ts,
  customToken,
}: {
  channelId: string;
  ts: string;
  customToken?: string;
}): Promise<{ success: boolean; error?: string }> {
  const client = getSlackWebClient(customToken);
  if (!client) return { success: false, error: "Slack client not configured" };

  try {
    await client.chat.delete({
      channel: channelId,
      ts,
    });
    return { success: true };
  } catch (err: any) {
    console.error("[SlackMessageService] Error deleting message:", err?.message || err);
    return { success: false, error: err?.message };
  }
}

/**
 * Add a reaction to a Slack message
 */
export async function addSlackReaction({
  channelId,
  ts,
  emoji,
  customToken,
}: {
  channelId: string;
  ts: string;
  emoji: string;
  customToken?: string;
}): Promise<{ success: boolean; error?: string }> {
  const client = getSlackWebClient(customToken);
  if (!client) return { success: false, error: "Slack client not configured" };

  try {
    await client.reactions.add({
      channel: channelId,
      timestamp: ts,
      name: emoji.replace(/^:|:$/g, ""),
    });
    return { success: true };
  } catch (err: any) {
    console.error("[SlackMessageService] Error adding reaction:", err?.message || err);
    return { success: false, error: err?.message };
  }
}

/**
 * Remove a reaction from a Slack message
 */
export async function removeSlackReaction({
  channelId,
  ts,
  emoji,
  customToken,
}: {
  channelId: string;
  ts: string;
  emoji: string;
  customToken?: string;
}): Promise<{ success: boolean; error?: string }> {
  const client = getSlackWebClient(customToken);
  if (!client) return { success: false, error: "Slack client not configured" };

  try {
    await client.reactions.remove({
      channel: channelId,
      timestamp: ts,
      name: emoji.replace(/^:|:$/g, ""),
    });
    return { success: true };
  } catch (err: any) {
    console.error("[SlackMessageService] Error removing reaction:", err?.message || err);
    return { success: false, error: err?.message };
  }
}
