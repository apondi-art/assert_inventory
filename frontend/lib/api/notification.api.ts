import { api, BaseApiService } from './base';
import { Notification } from '../types';

class NotificationApiService extends BaseApiService<Notification> {
  constructor() { super('/notifications'); }
  async unreadCount(): Promise<{ count: number }> { return api.get('/notifications/unread-count').then(r => r.data); }
  async markRead(id: string): Promise<void> { await api.patch(`/notifications/${id}/read`); }
  async markAllRead(): Promise<void> { await api.patch('/notifications/read-all'); }
}
export const notificationApi = new NotificationApiService();
