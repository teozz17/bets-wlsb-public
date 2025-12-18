import { EventReportData, WeeklyReportData } from "./types";

export interface INotificationService {
  sendEventReport(data: EventReportData): Promise<void>;
  sendWeeklyReport(data: WeeklyReportData): Promise<void>;
}