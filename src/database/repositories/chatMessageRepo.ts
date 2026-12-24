import { executeSql, fetchAll } from '../db';
import { ChatMessage, ChatSender } from '../../types';
import { toLocalISOString } from '../../utils/dateUtils';

export const chatMessageRepo = {
  getAll: async (limit: number = 100): Promise<ChatMessage[]> => {
    const rows = await fetchAll<ChatMessage>(
      `SELECT * FROM chat_messages ORDER BY id DESC LIMIT ?`,
      [limit]
    );
    return rows.reverse();
  },

  getRecentBotReplies: async (limit: number = 2): Promise<ChatMessage[]> => {
    const rows = await fetchAll<ChatMessage>(
      `SELECT * FROM chat_messages WHERE sender = 'bot' AND is_undone = 0 ORDER BY id DESC LIMIT ?`,
      [limit]
    );
    return rows.reverse();
  },

  add: async (
    sender: ChatSender,
    text: string,
    txIds?: number[]
  ): Promise<ChatMessage> => {
    const createdAt = toLocalISOString(new Date());
    const txIdsJson = txIds && txIds.length > 0 ? JSON.stringify(txIds) : null;
    const result = await executeSql(
      `INSERT INTO chat_messages (sender, text, tx_ids_json, is_undone, created_at)
       VALUES (?, ?, ?, 0, ?)`,
      [sender, text, txIdsJson, createdAt]
    );
    return {
      id: result.lastInsertRowId,
      sender,
      text,
      tx_ids_json: txIdsJson,
      is_undone: 0,
      created_at: createdAt,
    };
  },

  markUndone: async (id: number): Promise<boolean> => {
    const result = await executeSql(
      `UPDATE chat_messages SET is_undone = 1 WHERE id = ?`,
      [id]
    );
    return result.changes > 0;
  },

  clearAll: async (): Promise<void> => {
    await executeSql(`DELETE FROM chat_messages`);
  },
};
