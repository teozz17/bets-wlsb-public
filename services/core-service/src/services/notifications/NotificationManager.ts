import { INotificationService } from './INotificationService';
import { EventReportData, WeeklyReportData } from './types';

export class NotificationManager implements INotificationService {
  private services: INotificationService[] = [];

  addService(service: INotificationService): void {
    this.services.push(service);
  }

  getServiceCount(): number {
    return this.services.length;
  }

  async sendEventReport(data: EventReportData): Promise<void> {
    if (this.services.length === 0) {
      console.log('[NotificationManager] Sin servicios configurados, omitiendo envío.');
      return;
    }

    const results = await Promise.allSettled(
      this.services.map(service => service.sendEventReport(data))
    );

    results.forEach((result, index) => {
      if (result.status === 'rejected') {
        console.error(`[NotificationManager] Servicio ${index} falló:`, result.reason);
      }
    });
  }

  async sendWeeklyReport(data: WeeklyReportData): Promise<void> {
    if (this.services.length === 0) {
      console.log('[NotificationManager] Sin servicios configurados, omitiendo envío.');
      return;
    }

    const results = await Promise.allSettled(
      this.services.map(service => service.sendWeeklyReport(data))
    );

    results.forEach((result, index) => {
      if (result.status === 'rejected') {
        console.error(`[NotificationManager] Servicio ${index} falló:`, result.reason);
      }
    });
  }
}