// src/models/mongo/event.model.ts
import mongoose, { Schema, Document } from 'mongoose';

export interface IEvent extends Document {
  core_event_id: string;
  lso_event_id: string;
  local_team: string;
  visitor_team: string;
  championship: string;
  local_dividend: number;
  draw_dividend: number;
  visitor_dividend: number;
  start_date: Date;
  finish_date: Date | null;
  received_at: Date;
  
  // ACTUALIZADO: Agregados 'paused' y 'finished'
  status: 'pending' | 'accepted' | 'rejected' | 'paused' | 'finished';
  
  // ACTUALIZADO: Permite null explícitamente
  rejection_reason?: string | null;

  // NUEVO: Campo necesario para la lógica de pausa automática vs manual
  disabled_reason?: string | null;

  synced_to_postgres: boolean;
  synced_at?: Date;
}

const EventSchema = new Schema<IEvent>({
  core_event_id: { 
    type: String, 
    required: true, 
    unique: true,
    index: true 
  },
  lso_event_id: { 
    type: String, 
    required: true,
    index: true 
  },
  local_team: { type: String, required: true },
  visitor_team: { type: String, required: true },
  championship: { type: String, required: true, index: true },
  local_dividend: { type: Number, required: true },
  draw_dividend: { type: Number, required: true },
  visitor_dividend: { type: Number, required: true },
  start_date: { type: Date, required: true, index: true },
  finish_date: { type: Date, default: null },
  received_at: { type: Date, default: Date.now, index: true },
  
  status: { 
    type: String, 
    enum: ['pending', 'accepted', 'rejected', 'paused', 'finished'],
    default: 'pending',
    index: true
  },
  
  rejection_reason: { type: String, default: null },
  
  disabled_reason: { type: String, default: null },

  synced_to_postgres: { type: Boolean, default: false, index: true },
  synced_at: { type: Date }
}, {
  timestamps: true,
  collection: 'events'
});

EventSchema.index({ status: 1, synced_to_postgres: 1 });
EventSchema.index({ championship: 1, start_date: -1 });

export const EventModel = mongoose.model<IEvent>('Event', EventSchema);