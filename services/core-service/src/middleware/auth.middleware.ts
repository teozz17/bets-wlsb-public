import { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';

const JWT_SECRET = process.env.JWT_SECRET || "AguantelaPrimavera123";

if (!JWT_SECRET) {
  throw new Error('¡Error Crítico! Falta JWT_SECRET en las variables de entorno.');
}

/**
 * Define la interfaz de la Petición (Request) para que TypeScript
 */
export interface AuthRequest extends Request {
  userId?: string;
  userEmail?: string;
  userRoles?: string[];
}

/**
 * Define el formato esperado del Payload dentro de tu JWT interno.
 */
interface JwtPayload {
  userId: string;
  email: string;
  roles: string[];
}

/**
 * Middleware que decodifica el token.
 */
const authenticateToken = (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return res.status(401).json({ error: 'No se proporcionó un token o el formato es incorrecto' });
    }
    const token = authHeader.split(' ')[1];
    const payload = jwt.verify(token, JWT_SECRET) as JwtPayload;
    req.userId = payload.userId;
    req.userEmail = payload.email;
    req.userRoles = payload.roles.map(role => role.toLowerCase());
    next();
  } catch (error) {
    return res.status(401).json({ error: 'Token inválido o expirado' });
  }
};

/**
 * Middleware para proteger rutas com roles.
 *
 * @param roles Un array de roles permitidos (ej: ['user'] o ['fiscal', 'admin'])
 */
export const requireRoles = (roles: string[]) => {
  const requiredRoles = roles.map(r => r.toLowerCase());

  return (req: AuthRequest, res: Response, next: NextFunction) => {
        authenticateToken(req, res, (err?: any) => {
      if (err) {
        return; 
      }
      const userRoles = req.userRoles || [];
      const hasRole = requiredRoles.some(role => userRoles.includes(role));

      if (!hasRole) {
        return res.status(403).json({ 
          error: 'Acceso denegado. No tienes los permisos necesarios.',
          required: requiredRoles,
          yourRoles: userRoles
        });
      }
      next();
    });
  };
};

export const requireAuth = requireRoles(['user', 'fiscal', 'admin']);