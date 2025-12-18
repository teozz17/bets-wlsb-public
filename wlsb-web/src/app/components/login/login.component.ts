import { Component, AfterViewInit, ChangeDetectorRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { UserService } from '../../services/user.service';
import { AuthService } from '../../services/auth.service';
import { WalletService } from '../../services/wallet.service';
import { environment } from '../../../environments/environment';

declare const google: any;

@Component({
  selector: 'app-login',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './login.component.html',
  styleUrl: './login.component.scss'
})
export class LoginComponent implements AfterViewInit {
  email: string = '';
  password: string = '';
  loading: boolean = false;
  errorMessage: string = '';
  isFiscalLogin: boolean = false;

  constructor(
    private userService: UserService,
    private authService: AuthService,
    private walletService: WalletService,
    private router: Router,
    private cdr: ChangeDetectorRef
  ) {}

  ngAfterViewInit(): void {
    if (!this.isFiscalLogin) {
      this.waitForGoogleAndInitialize();
    }
  }

  private waitForGoogleAndInitialize(): void {
    const checkGoogle = () => {
      if (typeof google !== 'undefined' && google.accounts) {
        this.initializeGoogleSignIn();
      } else {
        setTimeout(checkGoogle, 100);
      }
    };
    
    checkGoogle();
  }

  private initializeGoogleSignIn(): void {
    try {
      if (!environment.googleClientId) {
        throw new Error('Google Client ID no configurado en environment');
      }

      console.log('[LoginComponent] Inicializando Google Sign-In con Client ID:', environment.googleClientId);
      console.log('[LoginComponent] Origen actual:', window.location.origin);

      google.accounts.id.initialize({
        client_id: environment.googleClientId,
        callback: (response: any) => this.handleGoogleLogin(response),
        auto_select: false
      });
      
      const buttonDiv = document.getElementById('googleSignInButton');
      if (buttonDiv) {
        google.accounts.id.renderButton(
          buttonDiv,
          { 
            theme: 'outline', 
            size: 'large', 
            width: 300,
            text: 'signin_with',
            shape: 'rectangular'
          }
        );
        console.log('[LoginComponent] Botón de Google renderizado exitosamente');
      } else {
        console.warn('[LoginComponent] No se encontró el div con id "googleSignInButton"');
      }
    } catch (error: any) {
      console.error('[LoginComponent] Error al inicializar Google Sign-In:', error);
      
      let errorMsg = 'Error al cargar Google Sign-In. ';
      if (error.message?.includes('origin') || error.message?.includes('client ID')) {
        errorMsg += 'El origen no está autorizado. Verifica la configuración en Google Cloud Console.';
      } else {
        errorMsg += 'Recarga la página o verifica la configuración.';
      }
      
      setTimeout(() => {
        this.errorMessage = errorMsg;
        this.cdr.detectChanges();
      }, 0);
    }
  }

  handleGoogleLogin(response: any): void {
    this.loading = true;
    this.errorMessage = '';

    const googleToken = response.credential;
    console.log('[LoginComponent] Token de Google recibido, enviando al backend...');

    this.authService.loginWithGoogle(googleToken).subscribe({
      next: (result) => {
        console.log('[LoginComponent] ✅ Login exitoso:', result);
        
        localStorage.setItem('wlsb_token', result.token);
        localStorage.removeItem('wlsb_wallet_balance');
        
        // Normalizar el rol del usuario
        const userRole = result.user.role || (result.user as any).roles?.[0] || 'user';
        
        // Solo refrescar wallet si NO es fiscal
        if (userRole !== 'fiscal') {
          this.walletService.refreshBalance();
        }
        
        const userWithBalance = {
          ...result.user,
          role: userRole,
          balance: userRole === 'fiscal' ? 0 : undefined // undefined para que se cargue desde el backend
        };
        
        console.log('[LoginComponent] Guardando usuario:', userWithBalance);
        this.userService.setUser(userWithBalance);
        
        // Solo suscribirse al balance si NO es fiscal
        if (userRole !== 'fiscal') {
          this.walletService.balance$.subscribe(balance => {
            if (balance >= 0) {
              const updatedUser = { ...userWithBalance, balance };
              this.userService.setUser(updatedUser);
            }
          });
        }
        
        setTimeout(() => {
          if (userRole === 'fiscal') {
            console.log('[LoginComponent] Redirigiendo fiscal a dashboard');
            this.router.navigate(['/fiscal/dashboard']);
          } else {
            this.router.navigate(['/events']);
          }
          this.loading = false;
        }, 500);
      },
      error: (error) => {
        console.error('❌ Error en login:', error);
        console.error('❌ Detalles del error:', {
          status: error.status,
          statusText: error.statusText,
          error: error.error,
          message: error.message
        });
        this.errorMessage = error.error?.error || error.error?.message || 'Error al iniciar sesión con Google';
        this.loading = false;
      }
    });
  }

  loginFiscal(): void {
    this.errorMessage = '';
    
    if (!this.email || !this.email.includes('@')) {
      this.errorMessage = 'Por favor ingresa un email válido';
      return;
    }

    if (!this.password || this.password.length < 6) {
      this.errorMessage = 'La contraseña debe tener al menos 6 caracteres';
      return;
    }

    this.loading = true;

    this.authService.loginFiscal(this.email, this.password).subscribe({
      next: (result) => {
        console.log('✅ Login fiscal exitoso:', result.user);
        
        localStorage.setItem('wlsb_token', result.token);
        
        // ✅ NO refrescar wallet para fiscales
        const userRole = result.user.role || (result.user as any).roles?.[0] || 'fiscal';
        
        const userWithBalance = {
          ...result.user,
          role: userRole,
          balance: 0 // Fiscales no tienen balance
        };
        
        console.log('[LoginComponent] Usuario fiscal normalizado:', userWithBalance);
        this.userService.setUser(userWithBalance);
        
        setTimeout(() => {
          if (userRole === 'fiscal') {
            console.log('[LoginComponent] Redirigiendo fiscal a dashboard');
            this.router.navigate(['/fiscal/dashboard']);
          } else {
            this.router.navigate(['/events']);
          }
          this.loading = false;
        }, 500);
      },
      error: (error) => {
        console.error('❌ Error en login fiscal:', error);
        this.errorMessage = error.error?.message || 'Credenciales inválidas';
        this.loading = false;
      }
    });
  }

  toggleLoginMode(): void {
    this.isFiscalLogin = !this.isFiscalLogin;
    this.errorMessage = '';
    this.email = '';
    this.password = '';
    
    if (!this.isFiscalLogin) {
      setTimeout(() => this.waitForGoogleAndInitialize(), 100);
    }
  }
}