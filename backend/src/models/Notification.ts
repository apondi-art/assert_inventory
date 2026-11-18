import db from '../config/db.config.js';

export interface Notification {
  id: string;
  user_id: string;
  type: string;
  title: string;
  message: string;
  link: string | null;
  is_read: boolean;
  created_at: string;
}

export const NotificationModel = {
  async create(data: {
    user_id: string;
    type: string;
    title: string;
    message: string;
    link?: string | null;
  }): Promise<Notification> {
    const [row] = await db('notifications')
      .insert({
        user_id: data.user_id,
        type: data.type,
        title: data.title,
        message: data.message,
        link: data.link ?? null,
      })
      .returning('*');
    return row;
  },

  async findByUserId(userId: string, limit = 50): Promise<Notification[]> {
    return db('notifications')
      .where({ user_id: userId })
      .orderBy('created_at', 'desc')
      .limit(limit);
  },

  async countUnread(userId: string): Promise<number> {
    const [{ count }] = await db('notifications')
      .where({ user_id: userId, is_read: false })
      .count('id as count');
    return Number(count);
  },

  async markAsRead(id: string, userId: string): Promise<void> {
    await db('notifications').where({ id, user_id: userId }).update({ is_read: true });
  },

  async markAllAsRead(userId: string): Promise<void> {
    await db('notifications').where({ user_id: userId, is_read: false }).update({ is_read: true });
  },
};
