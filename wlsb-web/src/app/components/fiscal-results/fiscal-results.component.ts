import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { EventService } from '../../services/event.service';
import { FiscalService } from '../../services/fiscal.service';
import { Observable } from 'rxjs';
import { map } from 'rxjs/operators';

interface FinishedEvent {
  id: string;
  eventId: string;
  localTeam: string;
  visitorTeam: string;
  championship: string;
  status: string;
}

@Component({
  selector: 'app-fiscal-results',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './fiscal-results.component.html',
  styleUrl: './fiscal-results.component.scss'
})
export class FiscalResultsComponent implements OnInit {
  finishedEvents$!: Observable<any[]>;
  selectedEvent: any = null;
  localGoals: number | null = null;
  visitorGoals: number | null = null;
  loading: boolean = false;
  errorMessage: string = '';
  successMessage: string = '';
  submitting: boolean = false;
  
  // Variables para el modal de confirmación
  showConfirmModal: boolean = false;

  constructor(
    private eventService: EventService,
    private fiscalService: FiscalService,
    private router: Router
  ) {}

  ngOnInit(): void {
    this.loadFinishedEvents();
  }

  loadFinishedEvents(): void {
    this.loading = true;
    this.finishedEvents$ = this.eventService.events$.pipe(
      map(events => {
        return events.filter(e => 
          e.status === 'finished' || 
          e.status === 'force_finished'
        );
      })
    );
    this.loading = false;
  }

  selectEvent(event: any): void {
    this.selectedEvent = event;
    this.localGoals = null;
    this.visitorGoals = null;
    this.errorMessage = '';
    this.successMessage = '';
  }

  cancelSelection(): void {
    this.selectedEvent = null;
    this.localGoals = null;
    this.visitorGoals = null;
    this.errorMessage = '';
    this.successMessage = '';
  }

  // Abre el modal de confirmación
  openConfirmModal(): void {
    // Validaciones antes de abrir el modal
    if (!this.selectedEvent) {
      this.errorMessage = 'Debes seleccionar un evento';
      return;
    }

    if (this.localGoals === null || this.visitorGoals === null) {
      this.errorMessage = 'Debes ingresar los goles de ambos equipos';
      return;
    }

    if (this.localGoals < 0 || this.visitorGoals < 0) {
      this.errorMessage = 'Los goles deben ser números positivos';
      return;
    }

    if (!Number.isInteger(this.localGoals) || !Number.isInteger(this.visitorGoals)) {
      this.errorMessage = 'Los goles deben ser números enteros';
      return;
    }

    // Si todas las validaciones pasan, abrir modal
    this.errorMessage = '';
    this.showConfirmModal = true;
  }

  // Cierra el modal
  closeConfirmModal(): void {
    this.showConfirmModal = false;
  }

  // Confirma y envía el resultado
  confirmSubmitResult(): void {
    this.showConfirmModal = false;
    this.submitResult();
  }

  submitResult(): void {
    this.submitting = true;
    this.errorMessage = '';
    this.successMessage = '';

    const eventId = this.selectedEvent.id;

    this.fiscalService.submitResult({
      eventId: eventId,
      localGoals: this.localGoals!,
      visitorGoals: this.visitorGoals!
    }).subscribe({
      next: (response) => {
        console.log('✅ Resultado ingresado:', response);
        this.successMessage = `Resultado ingresado exitosamente. Reporte enviado a Slack.`;
        this.submitting = false;
        
        // Navegar después de 3 segundos
        setTimeout(() => {
          this.router.navigate(['/fiscal/dashboard']);
        }, 3000);
      },
      error: (error) => {
        console.error('❌ Error ingresando resultado:', error);
        this.errorMessage = error.error?.error || 'Error al ingresar el resultado';
        this.submitting = false;
      }
    });
  }
}