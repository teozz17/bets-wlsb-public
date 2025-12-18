import { IValidationStrategy } from './IValidationStrategy';
import { EventPipelineContext } from '../EventPipelineContext';
import { sequelize } from '../../config/postgresdb';
import { QueryTypes } from 'sequelize';

interface DynamicRule {
    id: number;
    field_path: string;
    operator: string;
    value: string;
    error_message: string;
}

export class StructureValidationStrategy implements IValidationStrategy {
    name = 'StructureValidation';

    async execute(ctx: EventPipelineContext): Promise<EventPipelineContext> {
        const { eventData } = ctx;

        if (!eventData.championship || eventData.championship.trim() === '') {
            ctx.isValid = false;
            ctx.rejectionReason = 'Championship vacío';
            return ctx;
        }

        if (eventData.local_team.trim().toLowerCase() === eventData.visitor_team.trim().toLowerCase()) {
            ctx.isValid = false;
            ctx.rejectionReason = 'Local y Visitante son el mismo equipo';
            return ctx;
        }

        if (isNaN(new Date(eventData.start_date).getTime())) {
            ctx.isValid = false;
            ctx.rejectionReason = 'Fecha inválida';
            return ctx;
        }

        return ctx;
    }
}

//Dynamic Rules
export class DynamicRulesStrategy implements IValidationStrategy {
    name = 'DynamicRules';

    async execute(ctx: EventPipelineContext): Promise<EventPipelineContext> {
        if (!ctx.isValid) return ctx;

        const { local_dividend, draw_dividend, visitor_dividend } = ctx.eventData;
        
        const enrichedData = {
            ...ctx.eventData,
            computed_multiplication: local_dividend * draw_dividend * visitor_dividend,
            computed_max_dividend: Math.max(local_dividend, draw_dividend, visitor_dividend)
        };

        const rules = await sequelize.query<DynamicRule>(
            `SELECT * FROM dynamic_rules WHERE is_active = TRUE`,
            { type: QueryTypes.SELECT }
        );

        if (!rules.length) return ctx;

        for (const rule of rules) {
            const actualValue = enrichedData[rule.field_path];
            
            const isBroken = this.evaluateCondition(actualValue, rule.operator, rule.value);

            if (isBroken) {
                ctx.isValid = false;
                ctx.rejectionReason = `[DynamicRule] ${rule.error_message} (Valor: ${actualValue})`;
                return ctx;
            }
        }

        return ctx;
    }

    // Intérprete de condiciones
    private evaluateCondition(actual: any, operator: string, target: string): boolean {
        try {
            const numActual = parseFloat(actual);
            const numTarget = parseFloat(target);

            switch (operator) {
                case 'GREATER_THAN':
                    return numActual > numTarget;
                case 'LESS_THAN':
                    return numActual < numTarget;
                case 'EQUALS':
                    return actual == target;
                case 'NOT_EQUALS':
                    return actual != target;
                case 'CONTAINS':
                    return String(actual).toLowerCase().includes(String(target).toLowerCase());
                case 'DATE_EQUALS':
                    const d1 = new Date(actual).toISOString().split('T')[0];
                    const d2 = new Date(target).toISOString().split('T')[0];
                    return d1 === d2;
                case 'DATE_GREATER_THAN':
                    return new Date(actual).getTime() > new Date(target).getTime();
                case 'DATE_LESS_THAN':
                    return new Date(actual).getTime() < new Date(target).getTime();
                default:
                    console.warn(`Operador desconocido: ${operator}`);
                    return false;
            }
        } catch (e) {
            console.error(`Error evaluando regla ${operator}`, e);
            return false;
        }
    }
}