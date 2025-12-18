import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../environments/environment';

export interface LoginResponse {
  token: string;
  user: {
    id: string; // UUID
    email: string;
    name: string;
    role: string;
    is_active: boolean;
  };
}

@Injectable({
  providedIn: 'root'
})
export class AuthService {
  private apiUrl = `${environment.apiUrl}/auth`;

  constructor(private http: HttpClient) {}

  /**
   * Login con Google (usuarios normales)
   */
  loginWithGoogle(googleToken: string): Observable<LoginResponse> {
    return this.http.post<LoginResponse>(`${this.apiUrl}/google/login`, {
      googleToken: googleToken
    });
  }

  /**
   * Login Fiscal (email + password)
   */
  loginFiscal(email: string, password: string): Observable<LoginResponse> {
    return this.http.post<LoginResponse>(`${this.apiUrl}/fiscal/login`, {
      email,
      password
    });
  }

  /**
   * Logout
   */
  logout(): void {
    localStorage.removeItem('wlsb_token');
  }

  /**
   * Verificar si hay sesión activa
   */
  isAuthenticated(): boolean {
    return !!(localStorage.getItem('wlsb_token'));
  }

  /**
   * Obtener token
   */
  getToken(): string | null {
    return localStorage.getItem('wlsb_token');
  }
}