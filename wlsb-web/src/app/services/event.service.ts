import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable, BehaviorSubject, of } from 'rxjs';
import { map, catchError } from 'rxjs/operators';
import { Event } from '../models/event';
import { SocketService } from './socket.service';
import { environment } from '../../environments/environment';

@Injectable({
  providedIn: 'root'
})
export class EventService {
  private eventsSubject = new BehaviorSubject<Event[]>([]);
  public events$ = this.eventsSubject.asObservable();
  
  constructor(
    private socketService: SocketService,
    private http: HttpClient
  ) {
    this.loadEventsFromBackend();
    this.setupSocketListeners();
  }

  private loadEventsFromBackend(): void {
    this.getAllEvents().subscribe({
      next: (events) => {
        console.log('[EventService] Eventos cargados:', events.length);
        this.eventsSubject.next(events);
      },
      error: (error) => {
        console.error('Error cargando eventos:', error);
        this.eventsSubject.next([]);
      }
    });
  }

  public refreshEvents(): void {
    this.loadEventsFromBackend();
  }

  getAllEvents(): Observable<Event[]> {
  return this.http.get<{live: any[], upcoming: any[], finishedWithoutResult: any[]}>(`${environment.apiUrl}/events`)
    .pipe(
      map(response => {
        const liveEvents: Event[] = (response.live || []).map(event => this.mapBackendEvent(event));
        const upcomingEvents: Event[] = (response.upcoming || []).map(event => this.mapBackendEvent(event));
        const finishedEvents: Event[] = (response.finishedWithoutResult || []).map(event => this.mapBackendEvent(event));
        
        return [...liveEvents, ...upcomingEvents, ...finishedEvents];
      }),
      catchError(error => {
        console.error('Error en getAllEvents:', error);
        return of([]);
      })
    );
}

  getEventDetail(coreEventId: string): Observable<Event | null> {
    const cachedEvent = this.eventsSubject.value.find(e => e.core_event_id === coreEventId);
    
    if (cachedEvent) {
      return this.events$.pipe(
        map(events => events.find(e => e.core_event_id === coreEventId) || cachedEvent)
      );
    }

    console.log(`[EventService] Evento ${coreEventId} no en memoria. Buscando en API...`);
    return this.http.get<any>(`${environment.apiUrl}/events/${coreEventId}`).pipe(
      map(data => this.mapBackendEvent(data)),
      catchError(err => {
        console.error(`[EventService] Evento ${coreEventId} no encontrado en API.`);
        return of(null);
      })
    );
  }

  private mapBackendEvent(event: any): Event {
    return {
      id: Number(event.id),
      core_event_id: event.core_event_id ?? '',
      lso_event_id: event.lso_event_id ?? '',
      local_team: event.local_team ?? '',
      visitor_team: event.visitor_team ?? '',
      championship: event.championship ?? '',
      local_dividend: event.local_dividend?.toString() ?? '',
      draw_dividend: event.draw_dividend?.toString() ?? '',
      visitor_dividend: event.visitor_dividend?.toString() ?? '',
      start_date: event.start_date ?? '',
      finish_date: event.finish_date ?? null,
      status: event.status ?? '',
      fiscal_id: event.fiscal_id ?? null,
      created_at: event.created_at ?? '',
      updated_at: event.updated_at ?? '',
    };
  }

  private setupSocketListeners(): void {
    this.socketService.subscribeToAllUpdates();
    this.socketService.onDividendUpdate().subscribe((updateData: any) => {
      this.updateEventFromSocket(updateData);
    });
  }

  private updateEventFromSocket(updateData: any): void {
    const currentEvents = this.eventsSubject.value;
    
    const eventIndex = currentEvents.findIndex(e => 
      (updateData.core_event_id && e.core_event_id === updateData.core_event_id) ||
      (updateData.id && e.id === Number(updateData.id))
    );

    const updatedEvents = [...currentEvents];

    if (eventIndex === -1) {
      const newEvent = this.mapBackendEvent(updateData);
      updatedEvents.push(newEvent);
    } else {
      const eventToUpdate = updatedEvents[eventIndex];
      updatedEvents[eventIndex] = {
        ...eventToUpdate,
        local_dividend: updateData.local_dividend?.toString() ?? eventToUpdate.local_dividend,
        draw_dividend: updateData.draw_dividend?.toString() ?? eventToUpdate.draw_dividend,
        visitor_dividend: updateData.visitor_dividend?.toString() ?? eventToUpdate.visitor_dividend,
        status: updateData.status ?? eventToUpdate.status,
        updated_at: new Date().toISOString()
      };
    }
    this.eventsSubject.next(updatedEvents);
  }

  getLiveEvents(): Observable<Event[]> {
    return this.events$.pipe(map(events => events.filter(e => e.status === 'live' || e.status === 'paused')));
  }

  getUpcomingEvents(): Observable<Event[]> {
    return this.events$.pipe(map(events => events.filter(e => e.status === 'upcoming')));
  }

  getFinishedEvents(): Observable<Event[]> {
    return this.events$.pipe(
      map(events => events.filter(e => e.status === 'finished' || e.status === 'force_finished'))
    );
  }

  getEventById(id: number): Observable<Event | undefined> {
    return this.events$.pipe(map(events => events.find(e => e.id === id)));
  }

  getEventByCoreId(coreEventId: string): Observable<Event | undefined> {
    return this.events$.pipe(map(events => events.find(e => e.core_event_id === coreEventId)));
  }
}