import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { BehaviorSubject, Observable } from 'rxjs';
import { tap } from 'rxjs/operators';
import { User } from '../models/user';
import { environment } from '../../environments/environment';

@Injectable({
  providedIn: 'root'
})
export class UserService {
  private userSubject = new BehaviorSubject<User | null>(null);
  public user$ = this.userSubject.asObservable();
  
  private readonly STORAGE_KEY = 'wlsb_user';
  private readonly TOKEN_KEY = 'wlsb_token';
  private readonly API_URL = `${environment.apiUrl}/auth`;

  constructor(private http: HttpClient) {
    // 1. Carga memoria caché (rápido, pero puede ser vieja)
    const savedUser = this.loadUserFromStorage();
    if (savedUser) {
      this.userSubject.next(savedUser);
      // 2. IMPORTANTE: Verificar datos reales con el backend para corregir saldo fantasma
      this.refreshUserProfile(); 
    } else {
      this.userSubject.next(null);
    }
  }

  /**
   * Sincroniza el usuario con la base de datos real.
   * Corrige el problema de ver saldo viejo en localStorage.
   */
  refreshUserProfile(): void {
    // Usamos un endpoint que devuelva los datos del usuario (puede ser /auth/me o /wallet/me)
    // Si no tienes /auth/me, asegúrate de crearlo o usar uno existente que devuelva el usuario
    this.http.get<any>(`${environment.apiUrl}/wallet/me`).subscribe({
      next: (walletData) => {
        const currentUser = this.userSubject.value;
        if (currentUser) {
          // Actualizamos solo el saldo con la verdad del backend
          const realBalance = typeof walletData.balance === 'number' 
            ? walletData.balance 
            : parseFloat(String(walletData.balance || 0));

          const updatedUser = { ...currentUser, balance: realBalance };
          this.setUser(updatedUser);
        }
      },
      error: () => {
        // Si el token expiró, deslogueamos suavemente o no hacemos nada
        console.warn('No se pudo refrescar el perfil. Usando datos cacheados.');
      }
    });
  }

  // --- AUTENTICACIÓN ---

  loginWithGoogleBackend(googleToken: string): Observable<any> {
    return this.http.post(`${this.API_URL}/google/login`, { googleToken })
      .pipe(
        tap((response: any) => {
          this.saveToken(response.token);
          this.processLoginResponse(response.user);
          console.log('[UserService] Login Google exitoso');
        })
      );
  }

  loginFiscalBackend(email: string, password: string): Observable<any> {
    return this.http.post(`${this.API_URL}/fiscal/login`, { email, password })
      .pipe(
        tap((response: any) => {
          this.saveToken(response.token);
          this.processLoginResponse(response.user);
          console.log('[UserService] Login Fiscal exitoso');
        })
      );
  }

  logout(): void {
    this.userSubject.next(null);
    this.saveUserToStorage(null);
    localStorage.removeItem(this.TOKEN_KEY);
  }

  // Helper para evitar duplicar lógica en los dos logins
  private processLoginResponse(userData: any): void {
    const userRole = userData.role || userData.roles?.[0] || 'user';
    const balanceValue = userData.balance !== undefined 
      ? (typeof userData.balance === 'number' ? userData.balance : parseFloat(String(userData.balance || 0)))
      : 0;

    const userWithBalance = { 
      ...userData, 
      role: userRole,
      balance: balanceValue
    };
    this.setUser(userWithBalance);
  }

  // --- GESTIÓN DE ESTADO ---

  setUser(user: User): void {
    const userRole = user.role || (user as any).roles?.[0] || 'user';
    const normalizedUser: User = {
      ...user,
      role: userRole,
      balance: typeof user.balance === 'number' 
        ? user.balance 
        : parseFloat(String(user.balance || 0))
    };
    this.userSubject.next(normalizedUser);
    this.saveUserToStorage(normalizedUser);
  }

  getCurrentUser(): Observable<User | null> {
    return this.user$;
  }

  isAuthenticated(): boolean {
    return this.userSubject.value !== null;
  }
  
  getToken(): string | null {
    return localStorage.getItem(this.TOKEN_KEY);
  }

  // --- PERSISTENCIA LOCAL (Fontanería necesaria) ---

  private loadUserFromStorage(): User | null {
    try {
      const userJson = localStorage.getItem(this.STORAGE_KEY);
      if (!userJson) return null;
      
      const user = JSON.parse(userJson);
      if (user) {
        user.role = user.role || user.roles?.[0] || 'user';
        if (user.balance !== undefined) {
          user.balance = typeof user.balance === 'number' 
            ? user.balance 
            : parseFloat(String(user.balance || 0));
        }
      }
      return user;
    } catch (error) {
      console.error('Error cargando usuario local:', error);
      return null;
    }
  }
  
  private saveUserToStorage(user: User | null): void {
    try {
      if (user) {
        localStorage.setItem(this.STORAGE_KEY, JSON.stringify(user));
      } else {
        localStorage.removeItem(this.STORAGE_KEY);
      }
    } catch (error) {
      console.error('Error guardando usuario local:', error);
    }
  }

  private saveToken(token: string): void {
    localStorage.setItem(this.TOKEN_KEY, token);
  }
}