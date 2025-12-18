import { NotificationManager } from './NotificationManager';
import { SlackNotificationService } from './SlackNotificationService';

const notificationManager = new NotificationManager();


export function initializeNotifications(): void {
  // Slack
  if (process.env.SLACK_WEBHOOK_URL) {
    const slackService = new SlackNotificationService(process.env.SLACK_WEBHOOK_URL);
    notificationManager.addService(slackService);
    console.log('[Notifications] Slack habilitado');
  } else {
    console.log('[Notifications] Slack deshabilitado (falta SLACK_WEBHOOK_URL)');
  }

  //EMAIL
  // ACA AGREGARIAMOS EL SERVICIO DE EMAIL AL NOTIFICATION MANAGER

  const activeServices = notificationManager.getServiceCount();
  console.log(`[Notifications] 📊 Total de servicios activos: ${activeServices}`);
}

export { notificationManager };