import client from "./client";

export interface NotificationItem {
  id: string;
  project_id: string;
  project_name: string;
  image_id: string | null;
  subproject_id: string | null;
  subproject_name: string | null;
  alert_type: string;
  level: string;
  message: string;
  value: number;
  is_read: boolean;
  created_at: string;
}

export async function fetchNotifications(): Promise<NotificationItem[]> {
  const { data } = await client.get("/notifications");
  return data;
}

export async function markNotificationRead(id: string): Promise<NotificationItem> {
  const { data } = await client.patch(`/notifications/${id}/read`);
  return data;
}

export async function markAllNotificationsRead(): Promise<void> {
  await client.patch("/notifications/read-all");
}

export async function clearAllNotifications(): Promise<void> {
  await client.delete("/notifications");
}
