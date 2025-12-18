import { EventPipelineContext } from '../EventPipelineContext';

export interface IValidationStrategy {
  name: string;
  execute(context: EventPipelineContext): Promise<EventPipelineContext>;
}