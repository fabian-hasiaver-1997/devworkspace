import { IMessageRepository } from "./IMessageRepository";
import { ChatMessage } from "../../../src/types";
import { DatabaseManager } from "../DatabaseManager";

export class MessageRepository implements IMessageRepository {
  private getAdapter() {
    return DatabaseManager.getInstance().getAdapter();
  }

  async getMessages(channel = "#general", limit = 100): Promise<ChatMessage[]> {
    const adapter = this.getAdapter();
    if (!adapter || !adapter.isConnected()) return [];

    try {
      const rows = await adapter.query<any>(
        "SELECT * FROM messages WHERE channel = ? ORDER BY created_at ASC LIMIT ?",
        [channel, limit]
      );
      return rows.map(m => ({
        id: m.id,
        senderId: m.sender_id || undefined,
        senderName: m.sender_name,
        senderAvatarUrl: m.sender_avatar_url || undefined,
        text: m.text,
        channel: m.channel || "#general",
        isSystem: m.is_system === 1 || m.is_system === true,
        createdAt: m.createdAt || m.created_at
      }));
    } catch (err: any) {
      console.error("[MessageRepository] Error fetching messages:", err.message);
      return [];
    }
  }

  async saveMessage(msg: ChatMessage): Promise<ChatMessage> {
    const adapter = this.getAdapter();
    if (!adapter || !adapter.isConnected()) return msg;

    const id = msg.id || `msg-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`;
    const engine = adapter.getEngineType();
    const isSys = msg.isSystem ? 1 : 0;

    const params = [
      id, msg.senderId || null, msg.senderName, msg.senderAvatarUrl || null,
      msg.text, msg.channel || "#general", isSys, msg.createdAt || new Date().toISOString()
    ];

    if (engine === "sqlite") {
      await adapter.execute(`
        INSERT INTO messages (id, sender_id, sender_name, sender_avatar_url, text, channel, is_system, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(id) DO UPDATE SET
          text = excluded.text, channel = excluded.channel
      `, params);
    } else if (engine === "postgres") {
      await adapter.execute(`
        INSERT INTO messages (id, sender_id, sender_name, sender_avatar_url, text, channel, is_system, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(id) DO UPDATE SET
          text = EXCLUDED.text, channel = EXCLUDED.channel
      `, params);
    } else {
      await adapter.execute(`
        INSERT INTO messages (id, sender_id, sender_name, sender_avatar_url, text, channel, is_system, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
        ON DUPLICATE KEY UPDATE
          text = VALUES(text), channel = VALUES(channel)
      `, params);
    }

    return { ...msg, id };
  }
}
