import { getSlackWebClient } from "./slackClient";
import { SlackChannel, SlackUser, SlackIntegrationStatus } from "../../../src/types";
import { testSlackAuth } from "./slackClient";

// Cache users and channels to avoid hit rate limits
const userCache = new Map<string, SlackUser>();
const channelCache = new Map<string, SlackChannel>();

/**
 * Fetch all public and private channels the bot has access to
 */
export async function listSlackChannels(customToken?: string): Promise<SlackChannel[]> {
  const client = getSlackWebClient(customToken);
  if (!client) return [];

  try {
    const response = await client.conversations.list({
      types: "public_channel,private_channel",
      exclude_archived: true,
      limit: 200,
    });

    if (!response.channels) return [];

    const channels: SlackChannel[] = response.channels.map((ch: any) => ({
      id: ch.id || "",
      name: ch.name || "canal-sin-nombre",
      isPrivate: !!ch.is_private,
      isMember: !!ch.is_member,
      topic: ch.topic?.value || "",
      purpose: ch.purpose?.value || "",
      numMembers: ch.num_members || 0,
    }));

    channels.forEach((ch) => channelCache.set(ch.id, ch));
    return channels;
  } catch (err: any) {
    console.error("[SlackChannelService] Error listing channels:", err?.message || err);
    return Array.from(channelCache.values());
  }
}

/**
 * Fetch all users in the Slack workspace
 */
export async function listSlackUsers(customToken?: string): Promise<SlackUser[]> {
  const client = getSlackWebClient(customToken);
  if (!client) return [];

  try {
    const response = await client.users.list({ limit: 500 });
    if (!response.members) return [];

    const users: SlackUser[] = response.members
      .filter((m: any) => !m.deleted)
      .map((m: any) => ({
        id: m.id || "",
        name: m.name || m.profile?.display_name || m.profile?.real_name || "Usuario",
        realName: m.profile?.real_name || m.real_name || m.name || "",
        avatarUrl: m.profile?.image_192 || m.profile?.image_512 || m.profile?.image_48 || "",
        isBot: !!m.is_bot,
        isOnline: m.presence === "active",
        statusText: m.profile?.status_text || "",
      }));

    users.forEach((u) => userCache.set(u.id, u));
    return users;
  } catch (err: any) {
    console.error("[SlackChannelService] Error listing users:", err?.message || err);
    return Array.from(userCache.values());
  }
}

/**
 * Get detailed information for a single Slack user (cached or fetched)
 */
export async function getSlackUserInfo(userId: string, customToken?: string): Promise<SlackUser | null> {
  if (userCache.has(userId)) {
    return userCache.get(userId)!;
  }

  const client = getSlackWebClient(customToken);
  if (!client) return null;

  try {
    const res = await client.users.info({ user: userId });
    if (res.user) {
      const u = res.user;
      const slackUser: SlackUser = {
        id: u.id || userId,
        name: u.name || u.profile?.display_name || u.profile?.real_name || "Usuario",
        realName: u.profile?.real_name || u.real_name || u.name || "",
        avatarUrl: u.profile?.image_192 || u.profile?.image_512 || u.profile?.image_48 || "",
        isBot: !!u.is_bot,
        isOnline: (u as any).presence === "active",
        statusText: u.profile?.status_text || "",
      };
      userCache.set(userId, slackUser);
      return slackUser;
    }
  } catch (err: any) {
    console.warn(`[SlackChannelService] Could not fetch user info for ${userId}:`, err?.message);
  }

  return null;
}

/**
 * Get overall status of the Slack Integration
 */
export async function getSlackStatus(customToken?: string): Promise<SlackIntegrationStatus> {
  const authTest = await testSlackAuth(customToken);

  return {
    isConnected: authTest.success,
    botConnected: authTest.success,
    socketModeConnected: authTest.success && !!(process.env.SLACK_APP_TOKEN || customToken),
    botUserId: authTest.botUserId,
    botName: authTest.botName,
    teamName: authTest.teamName,
    teamId: authTest.teamId,
    error: authTest.error,
  };
}
