export interface EventPipelineContext {
  coreEventId: string;
  eventData: any; //Eventos
  timestamp: string;
  isValid: boolean;
  rejectionReason?: string;
  history?: string[];
}