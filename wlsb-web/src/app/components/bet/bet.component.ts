import { Component, OnInit, OnDestroy } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ActivatedRoute, Router } from '@angular/router';
import { Observable, Subscription, combineLatest } from 'rxjs';
import { switchMap, tap } from 'rxjs/operators';
import { FormsModule } from '@angular/forms';
import { EventService } from '../../services/event.service';
import { BetService } from '../../services/bet.service';
import { UserService } from '../../services/user.service';
import { WalletService } from '../../services/wallet.service';
import { LiveEvent } from '../../models/event'; 

@Component({
  selector: 'app-bet',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './bet.component.html',
  styleUrl: './bet.component.scss'
})
export class BetComponent implements OnInit, OnDestroy {
  event$!: Observable<LiveEvent | undefined>;
  currentEvent: LiveEvent | null = null;
  private eventSubscription!: Subscription;

  selectedOption: 'local' | 'draw' | 'visitor' = 'local';
  amount: number | null = null;
  potentialWinnings: number = 0;
  balance: number = 0;
  
  errorMessage: string = '';
  successMessage: string = ''; 
  
  existingBets: any[] = [];
  loadingBets: boolean = false;
  currentNumericEventId: number | null = null;

  constructor(
    private route: ActivatedRoute,
    private router: Router,
    private eventService: EventService,
    private betService: BetService,
    private userService: UserService,
    private walletService: WalletService
  ) {}

  ngOnInit(): void {
    const coreEventId = this.route.snapshot.paramMap.get('id');
    
    if (coreEventId) {
      this.event$ = this.eventService.getEventByCoreId(coreEventId).pipe(
        switchMap(event => {
          // CORREGIDO: Eliminada la restricción estricta de 'live'.
          // Ahora permite entrar si el evento existe, aunque esté pausado o sea upcoming.
          if (!event) {
            console.warn('Evento no encontrado o finalizado. Redirigiendo...');
            this.router.navigate(['/events']);
            return [];
          }
          return [event as LiveEvent];
        })
      );

      this.eventSubscription = this.event$.subscribe(event => {
        if (event) {
          this.currentEvent = event;
          
          if (this.currentNumericEventId !== event.id) {
            this.currentNumericEventId = event.id;
            this.loadExistingBets(event.id);
          }

          this.calculateWinnings();
        }
      });
    }
    
    combineLatest([
      this.userService.getCurrentUser(),
      this.walletService.balance$
    ]).subscribe(([user, walletBalance]) => {
      if (user) {
        this.balance = typeof walletBalance === 'number' ? walletBalance : parseFloat(String(walletBalance || 0));
      }
    });
    
    this.walletService.refreshBalance();
  }

  ngOnDestroy(): void {
    if (this.eventSubscription) {
      this.eventSubscription.unsubscribe();
    }
  }

  loadExistingBets(numericEventId: number): void {
    this.loadingBets = true;
    this.betService.getUserBets(numericEventId.toString()).subscribe({
      next: (bets) => {
        this.existingBets = bets;
        this.loadingBets = false;
      },
      error: (error) => {
        console.error('Error cargando apuestas:', error);
        this.loadingBets = false;
      }
    });
  }

  calculateWinnings(): void {
    if (this.currentEvent && this.amount && this.amount > 0) {
      const dividend = this.getDividendForOption(this.currentEvent, this.selectedOption);
      this.potentialWinnings = this.amount * dividend;
    } else {
      this.potentialWinnings = 0;
    }
  }

  getDividendForOption(event: LiveEvent, option: string): number {
    switch (option) {
      case 'local': return parseFloat(event.local_dividend);
      case 'draw': return parseFloat(event.draw_dividend);
      case 'visitor': return parseFloat(event.visitor_dividend);
      default: return 1;
    }
  }

  placeBet(): void {
    this.errorMessage = '';
    this.successMessage = ''; 

    if (!this.amount || this.amount <= 0) return;
    
    if (this.amount > this.balance) {
      this.errorMessage = 'Saldo insuficiente';
      return;
    }

    if (!this.currentEvent) return;

    // Validación extra: no permitir apostar si está pausado
    if (this.currentEvent.status === 'paused') {
        this.errorMessage = 'El evento está pausado momentáneamente.';
        return;
    }

    const betPayload = {
      eventId: this.currentEvent.id, 
      betOption: this.selectedOption,
      amount: this.amount
    };

    this.betService.placeBet(betPayload).subscribe({
      next: (response: any) => {
        if (response.newBalance !== undefined) {
          this.balance = parseFloat(String(response.newBalance));
          this.walletService.refreshBalance(); 
        } else {
          this.walletService.refreshBalance();
        }
        
        if (this.currentNumericEventId) {
          this.loadExistingBets(this.currentNumericEventId);
        }
        
        this.successMessage = '¡Apuesta realizada exitosamente!';
        this.amount = null; 
        this.potentialWinnings = 0;

        setTimeout(() => {
          this.router.navigate(['/events']);
        }, 1500);
      },
      error: (error) => {
        console.error('Error al realizar apuesta:', error);
        this.errorMessage = error.error?.error || 'Error al realizar la apuesta.';
        this.walletService.refreshBalance();
      }
    });
  }

  cancel(): void {
    this.router.navigate(['/events']);
  }

  goToDeposit(): void {
    this.router.navigate(['/deposit']);
  }
}