import { EventEmitter } from 'events';

/**
 * Un bus de eventos para pushear despues de ahcer sync
 */
export const appEventBus = new EventEmitter();

export const AppEvents = {
  EVENT_SYNCED: 'event:synced',
};