import mongoose, { Schema, Document } from 'mongoose';

export interface IDividendHistory extends Document {
  core_event_id: string;
  lso_event_id: string;
  local_dividend: number;
  draw_dividend: number;
  visitor_dividend: number;
  updated_at: Date;
  event_minute?: number;
}

const DividendHistorySchema = new Schema<IDividendHistory>({
  core_event_id: { 
    type: String, 
    required: true,
    index: true 
  },
  lso_event_id: { 
    type: String, 
    required: true,
    index: true 
  },
  local_dividend: { 
    type: Number, 
    required: true,
    min: 0
  },
  draw_dividend: { 
    type: Number, 
    required: true,
    min: 0
  },
  visitor_dividend: { 
    type: Number, 
    required: true,
    min: 0
  },
  updated_at: { 
    type: Date, 
    default: Date.now, 
    index: true 
  },
  event_minute: { 
    type: Number,
    min: 0
  }
}, {
  timestamps: false,
  collection: 'dividend_history'
});

DividendHistorySchema.index({ core_event_id: 1, updated_at: -1 });
DividendHistorySchema.index({ lso_event_id: 1, updated_at: -1 });

/**
 * Método estático para obtener el historial completo de un evento
 */
DividendHistorySchema.statics.getEventHistory = async function(coreEventId: string) {
  return this.find({ core_event_id: coreEventId })
    .sort({ updated_at: 1 })
    .lean();
};

/**
 * Método estático para obtener el último cambio de dividendos de un evento
 */
DividendHistorySchema.statics.getLatestChange = async function(coreEventId: string) {
  return this.findOne({ core_event_id: coreEventId })
    .sort({ updated_at: -1 })
    .lean();
};

/**
 * Método estático para obtener cambios en un rango de tiempo
 */
DividendHistorySchema.statics.getChangesInRange = async function(
  coreEventId: string, 
  startDate: Date, 
  endDate: Date
) {
  return this.find({
    core_event_id: coreEventId,
    updated_at: { $gte: startDate, $lte: endDate }
  })
  .sort({ updated_at: 1 })
  .lean();
};

export const DividendHistoryModel = mongoose.model<IDividendHistory>(
  'DividendHistory', 
  DividendHistorySchema
);