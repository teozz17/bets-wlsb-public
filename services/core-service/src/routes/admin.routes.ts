import express, { Response } from 'express';
import { AuthRequest } from '../middleware/auth.middleware';
import { Event } from '../models/postgres';
import { EventModel } from '../models/mongo/event.model';
import { sequelize } from '../config/postgresdb';
import path from 'path';
import { promises as fs } from 'fs';
import jwt from 'jsonwebtoken';
import { authService } from '../services/authService';
import { elasticLogger } from '../services/elasticLogger';

const router = express.Router();

router.put('/events/:id/status', async (req: AuthRequest, res: Response) => {
    const startTime = Date.now();
    const { id } = req.params;
    const { status, reason } = req.body;
    const fiscalId = req.userId;

    const allowedStatus = ['live', 'paused', 'force_finished'];
    if (!allowedStatus.includes(status)) {
        return res.status(400).json({ error: "Estado no válido.", allowed: allowedStatus });
    }

    const t = await sequelize.transaction();
    const dbStartTime = Date.now();

    let dbStatus = 'FAILURE';
    let httpStatus = 500;
    let errorMessage = 'Unknown error';

    try {
        const event = await Event.findByPk(id, { transaction: t, lock: t.LOCK.UPDATE });

        if (!event) {
            await t.rollback();
            httpStatus = 404;
            errorMessage = 'Evento no encontrado en Postgres';
            throw new Error(errorMessage);
        }

        if (event.status === 'finished' || event.status === 'force_finished') {
            await t.rollback();
            httpStatus = 409;
            errorMessage = 'Evento cerrado permanentemente.';
            throw new Error(errorMessage);
        }

        console.log(`[Admin] Fiscal ${fiscalId} cambia estado Evento ${id}: ${event.status} -> ${status}`);

        event.status = status;
        event.fiscal_id = fiscalId;
        
        if (status === 'force_finished') {
            event.finish_date = new Date();
        }

        let mongoUpdate: any = {};
        
        const manualReason = `Pausa Manual Fiscal: ${reason || status}`;

        if (status === 'paused') {
            mongoUpdate = { status: 'paused', disabled_reason: manualReason };
        } else if (status === 'force_finished') {
            mongoUpdate = { status: 'finished', finish_date: event.finish_date, disabled_reason: manualReason };
        } else {
            mongoUpdate = { status: 'accepted', disabled_reason: null, rejection_reason: null };
        }

        mongoUpdate.synced_to_postgres = true;
        mongoUpdate.synced_at = new Date();

        await event.save({ transaction: t });

        await EventModel.updateOne(
            { core_event_id: event.core_event_id },
            { $set: mongoUpdate }
        );

        await t.commit();

        dbStatus = 'SUCCESS';
        httpStatus = 200;
        errorMessage = 'Estado actualizado correctamente.';

    } catch (error) {
        await t.rollback();
        const dbErrorCode = (error as any)?.parent?.code || 'N/A';
        
        if (httpStatus === 500) httpStatus = 500; 

        await elasticLogger.log('ERROR', `Admin update failed: ${errorMessage}`, {
            userId: req.userId,
            event_id: id,
            transaction_type: 'ADMIN_UPDATE',
            action: status,
            db_status: dbStatus,
            db_error_code: dbErrorCode
        });
        
        return res.status(httpStatus).json({ error: errorMessage });

    } finally {
        const totalLatency = Date.now() - startTime;
        const dbLatency = Date.now() - dbStartTime;

        await elasticLogger.log(
            dbStatus === 'SUCCESS' ? 'INFO' : 'ERROR', 
            `Admin Status Change: ${status}`,
            {
                userId: req.userId,
                event_id: id,
                action: status,
                latency_ms: totalLatency,
                db_latency_ms: dbLatency,
                db_status: dbStatus,
                http_status: httpStatus
            }
        );
    }

    res.status(httpStatus).json({ message: errorMessage, event: Event });
});

router.post('/fiscals', async (req: AuthRequest, res: Response) => {
  try {
    const { email, password, name } = req.body;

    if (!email || !password) {
      return res.status(400).json({ error: 'Email y contraseña son requeridos' });
    }

    const fiscal = await authService.registerFiscal(email, password, name);

    res.status(201).json({ 
      message: 'Fiscal creado exitosamente',
      fiscal: {
        id: fiscal.id,
        email: fiscal.email,
        name: fiscal.name,
        role: fiscal.role
      }
    });

  } catch (error) {
    const errMsg = error instanceof Error ? error.message : 'Error desconocido';
    console.error('[AdminRoute] Error al crear fiscal:', errMsg);
    
    if (errMsg.includes('ya está registrado') || errMsg.includes('inválido') || errMsg.includes('debe tener')) {
      res.status(400).json({ error: errMsg });
    } else {
      res.status(500).json({ error: 'Error interno al crear el fiscal' });
    }
  }
});

export async function generateDevToken() {
    try {
        const JWT_SECRET = process.env.JWT_SECRET || 'default_secret';
        const FISCAL_EMAIL = 'fiscal@wlsb.com';

        const { User } = await import('../models/postgres');
        
        const fiscalUser = await User.findOne({
            where: { email: FISCAL_EMAIL },
            attributes: ['id', 'email', 'role']
        });

        if (!fiscalUser) {
            console.error(`No se encontró usuario con email: ${FISCAL_EMAIL}`);
            return;
        }

        const rolesPayload = fiscalUser.role 
            ? [fiscalUser.role] 
            : ['fiscal'];

        const token = jwt.sign(
            { 
                userId: fiscalUser.id, 
                email: fiscalUser.email, 
                roles: rolesPayload
            },
            JWT_SECRET,
            { expiresIn: '1d' }
        );

        const tokenPath = path.join(process.cwd(), 'token.txt');
        await fs.writeFile(tokenPath, token, 'utf8');
    } catch (error) {
        console.error('Error generando token de desarrollo:', error);
    }
}

export default router;