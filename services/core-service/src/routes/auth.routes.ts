import express, { Request, Response } from 'express';
import { authService } from '../services/authService'; // Importamos el servicio

const router = express.Router();

/**
 * Endpoint para usuarios normales
 */
router.post('/google/login', async (req: Request, res: Response) => {
  const { googleToken } = req.body;

  if (!googleToken) {
    return res.status(400).json({ error: 'No se proporcionó el token de Google' });
  }

  try {
    const { token, user } = await authService.loginWithGoogle(googleToken);
    res.json({
      message: 'Login de usuario exitoso',
      token: token,
      user: { id: user.id, email: user.email, name: user.name }
    });

  } catch (error) {
    if (error instanceof Error) {
      res.status(401).json({ error: error.message });
    } else {
      res.status(401).json({ error: 'An unknown authentication error occurred' });
    }
  }
});

/**
 * Endpoint para usuarios internos
 */
router.post('/fiscal/login', async (req: Request, res: Response) => {
  const { email, password } = req.body;

  if (!email || !password) {
    return res.status(400).json({ error: 'Email y contraseña son requeridos' });
  }

  try {
    const { token, user } = await authService.loginFiscal(email, password);

    res.json({
      message: 'Login de fiscal exitoso',
      token: token,
      user: { id: user.id, email: user.email, roles: [user.role] }
    });

  } catch (error) {
    if (error instanceof Error) {
      res.status(401).json({ error: error.message });
    } else {
      res.status(401).json({ error: 'An unknown authentication error occurred' });
    }
  }
});

export default router;