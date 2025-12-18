import { OAuth2Client } from 'google-auth-library';
import jwt from 'jsonwebtoken';
import bcrypt from 'bcrypt';
import { User, Wallet } from '../models/postgres';

const GOOGLE_CLIENT_ID = process.env.GOOGLE_CLIENT_ID || "";
const JWT_SECRET = process.env.JWT_SECRET || "";

if (!GOOGLE_CLIENT_ID || !JWT_SECRET) {
  throw new Error('Faltan variables de entorno: GOOGLE_CLIENT_ID o JWT_SECRET');
}

const client = new OAuth2Client(GOOGLE_CLIENT_ID);

class AuthService {

  public async loginWithGoogle(googleToken: string): Promise<{ token: string, user: User }> {
    try {
      const ticket = await client.verifyIdToken({
        idToken: googleToken,
        audience: GOOGLE_CLIENT_ID,
      });
      
      const payload = ticket.getPayload();
      if (!payload || !payload.email || !payload.sub) {
        throw new Error('Payload de Google inválido');
      }

      const [user, created] = await User.findOrCreate({
        where: { email: payload.email },
        defaults: {
          email: payload.email,
          name: payload.name,
          oauth_provider: 'google',
          oauth_id: payload.sub,
          role: 'user',
          is_active: true,
        }
      });

      const userData = user.get({ plain: true });

      if (created) {
        console.log(`[AuthService] Nuevo usuario 'user' creado: ${userData.email}. Creando wallet...`);

        if (!userData.id) {
          throw new Error('Error: usuario creado sin ID');
        }

        await Wallet.findOrCreate({
          where: { user_id: userData.id },
          defaults: { 
            user_id: userData.id, 
            balance: 0.00, 
            currency: 'USD'
          }
        });
      }

      const token = this.generateInternalJwt(userData);
      return { token, user };

    } catch (error) {
      console.error('[AuthService] Error en login de Google:', error);
      throw new Error('Token de Google inválido o expirado');
    }
  }

  public async loginFiscal(email: string, password: string): Promise<{ token: string, user: User }> {
    try {
      const user = await User.findOne({ 
        where: { email },
      });
      
      if (!user) {
        throw new Error('Credenciales inválidas (usuario no encontrado)');
      }

      const userData = user.get({ plain: true });
      
      console.log('[AuthService] Usuario encontrado:', userData);

      if (!userData.password_hash) {
        throw new Error('Credenciales inválidas (usuario no es fiscal)');
      }

      if (userData.role !== 'fiscal') {
        throw new Error('No autorizado (no es fiscal)');
      }

      const isPasswordValid = await bcrypt.compare(password, userData.password_hash);
      if (!isPasswordValid) {
        throw new Error('Credenciales inválidas (contraseña incorrecta)');
      }

      const token = this.generateInternalJwt(userData);
      return { token, user }; // ✅ Retorna user, no userData

    } catch (error) {
      console.error('[AuthService] Error en login de Fiscal:', error);
      throw new Error('Credenciales inválidas');
    }
  }

  public async registerFiscal(email: string, password: string, name?: string): Promise<User> {
    try {
      const existingUser = await User.findOne({ where: { email } });
      if (existingUser) {
        throw new Error('El email ya está registrado');
      }

      const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
      if (!emailRegex.test(email)) {
        throw new Error('Formato de email inválido');
      }

      if (password.length < 6) {
        throw new Error('La contraseña debe tener al menos 6 caracteres');
      }

      const saltRounds = 10;
      const passwordHash = await bcrypt.hash(password, saltRounds);

      const fiscal = await User.create({
        email,
        name: name || email.split('@')[0],
        password_hash: passwordHash,
        role: 'fiscal',
        is_active: true
      });

      const fiscalData = fiscal.get({ plain: true });
      console.log(`[AuthService] Nuevo fiscal creado: ${fiscalData.email}`);

      return fiscal;

    } catch (error) {
      console.error('[AuthService] Error al registrar fiscal:', error);
      if (error instanceof Error) {
        throw error;
      }
      throw new Error('Error al crear el fiscal');
    }
  }

  private generateInternalJwt(userData: any): string {
    console.log('[AuthService] Generando JWT para:', {
      id: userData.id,
      email: userData.email,
      role: userData.role
    });

    const jwtPayload = {
      userId: userData.id,  
      email: userData.email,
      roles: [userData.role]
    };

    const token = jwt.sign(jwtPayload, JWT_SECRET, {
      expiresIn: '1d',
    });

    console.log('[AuthService] Token generado exitosamente');
    return token;
  }
}

export const authService = new AuthService();