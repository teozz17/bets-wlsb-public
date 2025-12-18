import express, { Response } from 'express';
import { AuthRequest } from '../middleware/auth.middleware';
import { DynamicRule } from '../models/postgres/rules.model';

const router = express.Router();

/**
 * Obtener todas las reglas
 */
router.get('/', async (req: AuthRequest, res: Response) => {
  try {
    const rules = await DynamicRule.findAll({
      order: [['id', 'ASC']]
    });
    
    res.json(rules);
  } catch (error) {
    console.error('[Criteria] Error obteniendo reglas:', error);
    res.status(500).json({ error: 'Error interno al obtener reglas' });
  }
});

/**
 * Crear una nueva regla
 */
router.post('/', async (req: AuthRequest, res: Response) => {
  const { field_path, operator, value, error_message } = req.body;
  
  const validOperators = ['GREATER_THAN', 'LESS_THAN', 'EQUALS', 'NOT_EQUALS', 'CONTAINS', 'DATE_EQUALS', 'DATE_GREATER_THAN', 'DATE_LESS_THAN'];
  
  if (!validOperators.includes(operator)) {
      return res.status(400).json({ error: `Operador inválido. Permitidos: ${validOperators.join(', ')}` });
  }

  try {
    const newRule = await DynamicRule.create({
      field_path,
      operator,
      value,
      error_message,
      is_active: true
    });

    res.status(201).json({ message: 'Regla creada', rule: newRule });

  } catch (error) {
    console.error('[Criteria] Error creando regla:', error);
    res.status(500).json({ error: 'Error interno al crear regla' });
  }
});

/**
 * Modificar una regla existente
 */
router.put('/:id', async (req: AuthRequest, res: Response) => {
  const { id } = req.params;
  const { field_path, operator, value, error_message, is_active } = req.body;

  try {
    const rule = await DynamicRule.findByPk(id);

    if (!rule) {
        return res.status(404).json({ error: 'Regla no encontrada' });
    }

    await rule.update({
        field_path,
        operator,
        value,
        error_message,
        is_active
    });

    res.json({ message: 'Regla actualizada correctamente', rule });

  } catch (error) {
    console.error('[Criteria] Error actualizando regla:', error);
    res.status(500).json({ error: 'Error interno al actualizar regla' });
  }
});

/**
 * Eliminar una regla físicamente
 */
router.delete('/:id', async (req: AuthRequest, res: Response) => {
    const { id } = req.params;
    try {
        const deletedCount = await DynamicRule.destroy({
            where: { id }
        });

        if (deletedCount === 0) {
            return res.status(404).json({ error: 'Regla no encontrada' });
        }

        res.json({ message: 'Regla eliminada' });
    } catch (error) {
        console.error('[Criteria] Error eliminando regla:', error);
        res.status(500).json({ error: 'Error eliminando regla' });
    }
});

export default router;