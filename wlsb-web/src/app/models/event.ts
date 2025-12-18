export interface Event {
  id: number;
  core_event_id: string;
  lso_event_id: string;
  local_team: string;
  visitor_team: string;
  championship: string;
  local_dividend: string;
  draw_dividend: string;
  visitor_dividend: string;
  start_date: string;
  finish_date: string | null;
  status: string;
  fiscal_id: string | null;
  created_at: string;
  updated_at: string;
}

export interface LiveEvent extends Event {
  localDividend: number;
  drawDividend: number;
  visitorDividend: number;
}

export interface UpcomingEvent extends Event {
  startDate: string;
  startTime: string;
}

export type BetOption = 'local' | 'draw' | 'visitor';

export interface Bet {
  id?: string;
  eventId: string;
  betOption?: BetOption; // Para compatibilidad con el backend
  option?: BetOption; // Para compatibilidad con el modelo anterior
  amount: number;
  dividendAtBetTime?: number;
  potentialWinning?: number;
  status?: 'pending' | 'won' | 'lost' | 'refunded';
  createdAt?: string;
  timestamp?: string; // Para compatibilidad
  resultProcessedAt?: string;
  event?: {
    localTeam?: string;
    visitorTeam?: string;
    championship?: string;
    status?: string;
  };
}

