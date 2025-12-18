import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Router } from '@angular/router';
import { Observable, combineLatest } from 'rxjs';
import { map } from 'rxjs/operators';
import { EventService } from '../../services/event.service';
import { FiscalService } from '../../services/fiscal.service';
import { UserService } from '../../services/user.service';
import { Event, LiveEvent, UpcomingEvent } from '../../models/event';
import { SocketService } from '../../services/socket.service';

@Component({
  selector: 'app-events',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './events.component.html',
  styleUrl: './events.component.scss'
})
export class EventsComponent implements OnInit {
  liveEvents$!: Observable<Event[]>;
  upcomingEvents$!: Observable<Event[]>;
  finishedEvents$!: Observable<Event[]>;
  
  isFiscal: boolean = false;
  loading: boolean = false;
  errorMessage: string = '';
  successMessage: string = '';
  
  // Variables para el modal
  showFinishModal: boolean = false;
  eventToFinish: Event | null = null;

  constructor(
    private eventService: EventService,
    private fiscalService: FiscalService,
    private userService: UserService,
    private socketService: SocketService,
    private router: Router
  ) {}

  ngOnInit(): void {
    const user$ = this.userService.getCurrentUser();
    const allLiveEvents$ = this.eventService.getLiveEvents();
    const allUpcomingEvents$ = this.eventService.getUpcomingEvents();
    const allFinishedEvents$ = this.eventService.getFinishedEvents();

    user$.subscribe(user => {
      if (user) {
        const userRole = user.role || (user as any).roles?.[0];
        this.isFiscal = userRole === 'fiscal';
      } else {
        this.isFiscal = false;
      }
    });
    
    this.upcomingEvents$ = allUpcomingEvents$;
    this.liveEvents$ = allLiveEvents$;
    this.finishedEvents$ = allFinishedEvents$;
  }

  placeBet(event: Event): void {
    if (!this.isFiscal) {
      this.router.navigate(['/bet', event.core_event_id]);
    }
  }

  pauseEvent(event: Event): void {
    this.updateEventStatus(event.id, 'paused', 'Pausado por fiscal');
  }

  resumeEvent(event: Event): void {
    this.updateEventStatus(event.id, 'live', 'Reactivado por fiscal');
  }

  finishEvent(event: Event): void {
    this.eventToFinish = event;
    this.showFinishModal = true;
  }

  confirmFinishEvent(): void {
    if (this.eventToFinish) {
      this.updateEventStatus(this.eventToFinish.id, 'force_finished', 'Finalizado forzadamente por fiscal');
      this.closeFinishModal();
    }
  }

  closeFinishModal(): void {
    this.showFinishModal = false;
    this.eventToFinish = null;
  }

  private updateEventStatus(eventId: number, status: string, reason?: string): void {
    this.loading = true;
    this.errorMessage = '';
    this.successMessage = '';

    this.fiscalService.updateEventStatus(eventId, {
      status: status as 'live' | 'paused' | 'force_finished',
      reason: reason
    }).subscribe({
      next: (response) => {
        this.successMessage = `Evento ${status === 'paused' ? 'pausado' : status === 'live' ? 'reactivado' : 'finalizado'} correctamente`;
        this.loading = false;
        
        this.eventService.refreshEvents();
        
        setTimeout(() => this.successMessage = '', 3000);
      },
      error: (error) => {
        this.errorMessage = error.error?.error || 'Error al actualizar el estado del evento';
        this.loading = false;
      }
    });
  }
}