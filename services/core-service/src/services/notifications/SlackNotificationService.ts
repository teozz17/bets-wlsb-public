import axios from "axios";
import { INotificationService } from "./INotificationService";
import { EventReportData, WeeklyReportData } from "./types";

function formatCurrency(amount: number): string {
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD'
  }).format(amount);
}

export class SlackNotificationService implements INotificationService {
  private isEnabled: boolean = false;

  constructor(private webhookUrl?: string) {
    this.isEnabled = !!webhookUrl;
  }

  public async sendEventReport(data: EventReportData): Promise<void> {
    if (!this.isEnabled || !this.webhookUrl) {
      console.log('[SlackNotificationService] Envío omitido (servicio deshabilitado).');
      return;
    }

    const margin = (data.totalReceived > 0) 
      ? ((data.profitability / data.totalReceived) * 100).toFixed(2) 
      : '0.00';

    try {
      const payload = {
        text: `Reporte de Evento: ${data.eventName} | Rentabilidad: ${formatCurrency(data.profitability)}`,
        
        blocks: [
          {
            "type": "header",
            "text": {
              "type": "plain_text",
              "text": "📈 Reporte de Rentabilidad de Evento"
            }
          },
          {
            "type": "section",
            "fields": [
              { "type": "mrkdwn", "text": `*Evento:*\n${data.eventName}` },
              { "type": "mrkdwn", "text": `*Liga:*\n${data.championship}` },
              { "type": "mrkdwn", "text": `*Resultado Final:*\n${data.result}` }
            ]
          },
          { "type": "divider" },
          {
            "type": "section",
            "fields": [
              { "type": "mrkdwn", "text": `*Total Recibido:*\n${formatCurrency(data.totalReceived)}` },
              { "type": "mrkdwn", "text": `*Total Pagado:*\n${formatCurrency(data.totalPaid)}` },
              { "type": "mrkdwn", "text": `*Apuestas Totales:*\n${data.totalBets}` },
              { "type": "mrkdwn", "text": `*Apuestas Ganadoras:*\n${data.winningBets}` }
            ]
          },
          { "type": "divider" },
          {
            "type": "section",
            "fields": [
              { "type": "mrkdwn", "text": `*Rentabilidad (Monto):*\n*${formatCurrency(data.profitability)}*` },
              { "type": "mrkdwn", "text": `*Rentabilidad (Margen):*\n*${margin}%*` }
            ]
          }
        ]
      };

      await axios.post(this.webhookUrl, payload);
      console.log(`[SlackNotificationService] Reporte de rentabilidad para evento ${data.eventName} enviado.`);

    } catch (error) {
        if (error instanceof Error) {
            console.error('[SlackNotificationService] Error al enviar el reporte a Slack:', error.message);
        } else {
            console.error('[SlackNotificationService] Error desconocido:', error);
        }
    }
  }

  public async sendWeeklyReport(data: WeeklyReportData): Promise<void> {
    if (!this.isEnabled || !this.webhookUrl) {
      console.log('[SlackService] Envío de reporte semanal omitido (deshabilitado).');
      return;
    }
    
    const week = new Date(data.week_start).toLocaleDateString('es-UY', {
      day: 'numeric', month: 'long', year: 'numeric'
    });
    
    const margin = (data.total_amount_received > 0) 
        ? ((data.total_profitability / data.total_amount_received) * 100).toFixed(2) 
        : '0.00';

    try {
      const payload = {
        text: `Reporte Semanal (Semana del ${week}) | Rentabilidad: ${formatCurrency(data.total_profitability)}`,
        blocks: [
          {
            "type": "header",
            "text": { "type": "plain_text", "text": "📊 Reporte de Rentabilidad Semanal" }
          },
          {
            "type": "context",
            "elements": [
              { "type": "mrkdwn", "text": `*Reporte para la semana del ${week}*` }
            ]
          },
          { "type": "divider" },
          {
            "type": "section",
            "fields": [
              { "type": "mrkdwn", "text": `*Eventos Totales:*\n${data.total_events}` },
              { "type": "mrkdwn", "text": `*Eventos Finalizados:*\n${data.finished_events}` },
              { "type": "mrkdwn", "text": `*Eventos Pendientes:*\n${data.pending_events}` }
            ]
          },
          { "type": "divider" },
          {
            "type": "section",
            "fields": [
              { "type": "mrkdwn", "text": `*Total Recibido:*\n${formatCurrency(data.total_amount_received)}` },
              { "type": "mrkdwn", "text": `*Total Pagado:*\n${formatCurrency(data.total_amount_paid)}` },
              { "type": "mrkdwn", "text": `*Apuestas Totales:*\n${data.total_bets}` }
            ]
          },
          { "type": "divider" },
          {
            "type": "section",
            "fields": [
              { "type": "mrkdwn", "text": `*Rentabilidad (Monto):*\n*${formatCurrency(data.total_profitability)}*` },
              { "type": "mrkdwn", "text": `*Rentabilidad (Margen):*\n*${margin}%*` }
            ]
          }
        ]
      };

      await axios.post(this.webhookUrl, payload);
      console.log(`[SlackService] Reporte de rentabilidad semanal enviado.`);

    } catch (error) {
      const errMsg = (error instanceof Error) ? error.message : String(error);
      console.error('[SlackService] Error al enviar el reporte semanal a Slack:', errMsg);
    }
  }
}