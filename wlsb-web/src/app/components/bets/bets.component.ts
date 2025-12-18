import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Router } from '@angular/router';
import { Observable, of } from 'rxjs';
import { map, catchError } from 'rxjs/operators';
import { BetService } from '../../services/bet.service';

// Interfaz para la vista (Normalizada)
interface BetView {
  id: number;
  eventId: string; // ID para navegar
  eventName: string;
  betOption: string; // 'local', 'draw', 'visitor'
  selectionName: string; // 'Gana Local', 'Empate', etc.
  amount: number;
  dividend: number;
  potentialWin: number;
  status: 'pending' | 'won' | 'lost' | 'refunded';
  date: string;
}

@Component({
  selector: 'app-bets',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './bets.component.html',
  styleUrl: './bets.component.scss'
})
export class BetsComponent implements OnInit {
  bets$!: Observable<BetView[]>;
  loading: boolean = true;
  errorMessage: string = '';

  constructor(
    private betService: BetService,
    private router: Router
  ) {}

  ngOnInit(): void {
    this.loadBets();
  }

  loadBets(): void {
    this.loading = true;
    this.bets$ = this.betService.getUserBets().pipe(
      map(bets => {
        this.loading = false;
        return bets
          .map(bet => this.mapBetToView(bet))
          .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
      }),
      catchError(error => {
        console.error('Error cargando historial de apuestas:', error);
        this.errorMessage = 'No se pudo cargar el historial de apuestas.';
        this.loading = false;
        return of([]);
      })
    );
  }

  navigateToEvent(eventId: string): void {
    if (eventId) {
      this.router.navigate(['/bet', eventId]);
    }
  }

  goBack(): void {
    this.router.navigate(['/balance']);
  }

  private mapBetToView(data: any): BetView {
    // Determinar nombre del evento (Asumiendo que el backend incluye el objeto 'event')
    // Si el backend no trae el evento anidado, mostrará "Evento #ID"
    const eventObj = data.event || data.Event || {};
    const local = eventObj.local_team || eventObj.localTeam || 'Local';
    const visitor = eventObj.visitor_team || eventObj.visitorTeam || 'Visita';
    const eventName = (eventObj.local_team) 
      ? `${local} vs ${visitor}` 
      : `Evento #${data.event_id || data.eventId}`;

    const option = data.bet_option || data.betOption;
    let selection = option;
    if (option === 'local') selection = `Gana ${local}`;
    else if (option === 'visitor') selection = `Gana ${visitor}`;
    else if (option === 'draw') selection = 'Empate';

    return {
      id: data.id,
      eventId: eventObj.core_event_id || eventObj.lso_event_id || data.event_id?.toString(),
      eventName: eventName,
      betOption: option,
      selectionName: selection,
      amount: parseFloat(data.amount),
      dividend: parseFloat(data.dividend_at_bet_time || data.dividendAtBetTime || 0),
      potentialWin: parseFloat(data.potential_winning || data.potentialWinning || 0),
      status: data.status,
      date: data.created_at || data.createdAt || new Date().toISOString()
    };
  }
}