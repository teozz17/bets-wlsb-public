import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Router } from '@angular/router';
import { UserService } from '../../services/user.service';
import { EventService } from '../../services/event.service';
import { FiscalService } from '../../services/fiscal.service';
import { User } from '../../models/user';
import { Observable } from 'rxjs';
import { map } from 'rxjs/operators';

@Component({
  selector: 'app-fiscal-dashboard',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './fiscal-dashboard.component.html',
  styleUrl: './fiscal-dashboard.component.scss'
})
export class FiscalDashboardComponent implements OnInit {
  user$!: Observable<User | null>;
  totalEvents$!: Observable<number>;
  liveEvents$!: Observable<number>;
  pausedEvents$!: Observable<number>;
  finishedEvents$!: Observable<number>;

  constructor(
    private userService: UserService,
    private eventService: EventService,
    private fiscalService: FiscalService,
    private router: Router
  ) {}

  ngOnInit(): void {
    this.user$ = this.userService.getCurrentUser();
    
    // Recargar eventos al iniciar el dashboard
    this.eventService.refreshEvents();
    
    this.totalEvents$ = this.eventService.events$.pipe(
      map(events => events.length)
    );

    // CORREGIDO: Eliminado 'e.isLive' que ya no existe. Usamos solo 'status'.
    this.liveEvents$ = this.eventService.events$.pipe(
      map(events => events.filter(e => e.status === 'live').length)
    );

    this.pausedEvents$ = this.eventService.events$.pipe(
      map(events => events.filter(e => e.status === 'paused').length)
    );

    this.finishedEvents$ = this.eventService.events$.pipe(
      map(events => events.filter(e => e.status === 'finished' || e.status === 'force_finished').length)
    );
  }

  navigateToCriteria(): void {
    this.router.navigate(['/fiscal/criteria']);
  }

  navigateToResults(): void {
    this.router.navigate(['/fiscal/results']);
  }

  navigateToReports(): void {
    this.router.navigate(['/fiscal/reports']);
  }

  navigateToEvents(): void {
    this.router.navigate(['/events']);
  }

  navigateToCreateFiscal(): void {
    this.router.navigate(['/fiscal/create-fiscal']);
  }
}