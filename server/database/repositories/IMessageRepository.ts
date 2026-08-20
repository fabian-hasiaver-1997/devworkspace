import { ChatMessage } from "../../../src/types";

export interface IMessageRepository {
  getMessages(channel?: string, limit?: number): Promise<ChatMessage[]>;
  saveMessage(msg: ChatMessage): Promise<ChatMessage>;
}
