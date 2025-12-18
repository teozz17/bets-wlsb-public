import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable, BehaviorSubject } from 'rxjs';
import { map, tap } from 'rxjs/operators';
import { Bet } from '../models/event';
import { environment } from '../../environments/environment';

export interface PlaceBetRequest {
  eventId: string | number;
  betOption: 'local' | 'draw' | 'visitor';
  amount: number | null;
}

export interface PlaceBetResponse {
  message: string;
  bet: {
    id: number;
    user_id: number;
    event_id: number;
    bet_option: string;
    amount: number;
    dividend_at_bet_time: number;
    potential_winning: number;
    status: string;
    created_at: string;
  };
}

@Injectable({
  providedIn: 'root'
})
export class BetService {
  private betsSubject = new BehaviorSubject<Bet[]>([]);
  public bets$ = this.betsSubject.asObservable();
  private apiUrl = `${environment.apiUrl}/bets`;

  constructor(private http: HttpClient) {}

  placeBet(bet: PlaceBetRequest): Observable<PlaceBetResponse> {
    return this.http.post<PlaceBetResponse>(this.apiUrl, {
      eventId: bet.eventId,
      betOption: bet.betOption,
      amount: bet.amount
    }).pipe(
      tap(response => {
        console.log('Apuesta realizada exitosamente:', response);
      })
    );
  }

  getUserBets(eventId?: string | number): Observable<Bet[]> {
  let url = this.apiUrl;
  if (eventId) {
    url += `?eventId=${eventId}`;
  }
  
  return this.http.get<{ bets: any[] }>(url).pipe(
      map(response => {
        return response.bets.map(bet => ({
          id: bet.id,
          eventId: bet.event_id || bet.Event?.id || '',
          betOption: bet.bet_option,
          option: bet.bet_option,
          amount: parseFloat(String(bet.amount || 0)),
          dividendAtBetTime: bet.dividend_at_bet_time ? parseFloat(String(bet.dividend_at_bet_time)) : undefined,
          potentialWinning: bet.potential_winning ? parseFloat(String(bet.potential_winning)) : undefined,
          status: bet.status,
          createdAt: bet.created_at,
          timestamp: bet.created_at,
          resultProcessedAt: bet.result_processed_at,
          event: bet.Event
        } as Bet));
      }),
      tap(bets => {
        this.betsSubject.next(bets);
      })
    );
  }
}

