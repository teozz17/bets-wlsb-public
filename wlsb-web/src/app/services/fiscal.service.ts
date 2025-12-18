import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../environments/environment';

export interface DynamicRule {
  id?: number;
  field_path: string;
  operator: 'GREATER_THAN' | 'LESS_THAN' | 'EQUALS' | 'NOT_EQUALS' | 'CONTAINS' | 'DATE_EQUALS' | 'DATE_GREATER_THAN' | 'DATE_LESS_THAN';
  value: string;
  error_message: string;
  is_active: boolean;
  created_at?: string;
  updated_at?: string;
}

export interface ResultSubmission {
  eventId: string;
  localGoals: number;
  visitorGoals: number;
}

export interface ResultResponse {
  message: string;
  report: {
    event_id: string;
    total_bets: number;
    total_winning_bets: number;
    total_amount_received: number;
    total_amount_paid: number;
    profitability: number;
    local_goals: number;
    visitor_goals: number;
  };
}

export interface WeeklyReportData {
  week_start: string;
  total_events: number;
  finished_events: number;
  pending_events: number;
  total_bets: number;
  total_winning_bets: number;
  total_amount_received: number;
  total_amount_paid: number;
  total_profitability: number;
}

export interface EventStatusUpdate {
  status: 'live' | 'paused' | 'force_finished';
  reason?: string;
}

@Injectable({
  providedIn: 'root'
})
export class FiscalService {
  private readonly apiUrl = environment.apiUrl;

  constructor(private http: HttpClient) {}

  // ========== CRITERIOS DE APROBACIÓN==========

  /**
   * Obtener todas las reglas de criterios
   */
  getCriteria(): Observable<DynamicRule[]> {
    return this.http.get<DynamicRule[]>(`${this.apiUrl}/criteria`);
  }

  /**
   * Crear una nueva regla
   */
  createRule(rule: Omit<DynamicRule, 'id' | 'created_at' | 'updated_at'>): Observable<{ message: string; rule: DynamicRule }> {
    return this.http.post<{ message: string; rule: DynamicRule }>(`${this.apiUrl}/criteria`, rule);
  }

  /**
   * Actualizar una regla existente
   */
  updateRule(id: number, rule: Partial<DynamicRule>): Observable<{ message: string; rule: DynamicRule }> {
    return this.http.put<{ message: string; rule: DynamicRule }>(`${this.apiUrl}/criteria/${id}`, rule);
  }

  /**
   * Eliminar una regla
   */
  deleteRule(id: number): Observable<{ message: string }> {
    return this.http.delete<{ message: string }>(`${this.apiUrl}/criteria/${id}`);
  }

  // ========== INGRESO DE RESULTADOS ==========

  /**
   * Ingresar resultado de un evento
   * Ingreso de resultado
   */
  submitResult(result: ResultSubmission): Observable<ResultResponse> {
    return this.http.post<ResultResponse>(`${this.apiUrl}/results`, result);
  }

  // ========== REPORTES DE RENTABILIDAD ==========

  /**
   * Generar y enviar reporte semanal a Slack
   * Envío de reporte de rentabilidad de la semana
   */
  generateWeeklyReport(): Observable<{ message: string; data: WeeklyReportData }> {
    return this.http.post<{ message: string; data: WeeklyReportData }>(`${this.apiUrl}/profitability/weekly-report`, {});
  }

  // ========== ADMINISTRACIÓN DE EVENTOS ==========

  /**
   * Cambiar estado de un evento (pausar, reactivar, finalizar)
   */
  updateEventStatus(eventId: number, status: EventStatusUpdate): Observable<{ message: string; event: any }> {
    return this.http.put<{ message: string; event: any }>(`${this.apiUrl}/admin/events/${eventId}/status`, status);
  }

  // ========== GESTIÓN DE FISCALES ==========

  /**
   * Crear un nuevo fiscal
   */
  createFiscal(email: string, password: string, name?: string): Observable<{ message: string; fiscal: any }> {
    return this.http.post<{ message: string; fiscal: any }>(`${this.apiUrl}/admin/fiscals`, {
      email,
      password,
      name
    });
  }
}

