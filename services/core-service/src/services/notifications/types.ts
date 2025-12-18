export interface EventReportData {
  eventName: string;
  championship: string;
  result: string;
  totalBets: number;
  winningBets: number;
  totalReceived: number;
  totalPaid: number;
  profitability: number;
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