import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Router, NavigationEnd, RouterOutlet } from '@angular/router';
import { filter, take } from 'rxjs';
import { NavbarComponent } from './components/navbar/navbar.component';
import { UserService } from './services/user.service';

@Component({
  selector: 'app-root',
  standalone: true,
  imports: [CommonModule, RouterOutlet, NavbarComponent],
  templateUrl: './app.html',
  styleUrl: './app.scss'
})
export class App implements OnInit {
  protected title = 'wlsb-web';
  showNavbar: boolean = false;

  constructor(
    private router: Router,
    private userService: UserService
  ) {
    this.router.events
      .pipe(filter(event => event instanceof NavigationEnd))
      .subscribe((event: any) => {
        this.showNavbar = event.url !== '/login';
      });
  }

  ngOnInit(): void {
    this.userService.getCurrentUser().pipe(take(1)).subscribe(user => {
      if (user) {
        // Normalizar el rol: puede venir como 'role' o 'roles'
        const userRole = user.role || (user as any).roles?.[0] || 'user';
        
        if (this.router.url === '/login') {
          // Redirigir según el rol del usuario desde login
          if (userRole === 'fiscal') {
            console.log('[App] Usuario fiscal detectado, redirigiendo a dashboard');
            this.router.navigate(['/fiscal/dashboard']);
          } else {
            this.router.navigate(['/events']);
          }
        } else if (this.router.url === '/') {
          // Si hay usuario y está en la raíz, redirigir según rol
          if (userRole === 'fiscal') {
            console.log('[App] Usuario fiscal en raíz, redirigiendo a dashboard');
            this.router.navigate(['/fiscal/dashboard']);
          } else {
            this.router.navigate(['/events']);
          }
        } else if (this.router.url === '/events' && userRole === 'fiscal') {
          // Si un fiscal accede directamente a /events, redirigir al dashboard
          console.log('[App] Fiscal intentando acceder a /events, redirigiendo a dashboard');
          this.router.navigate(['/fiscal/dashboard']);
        }
      } else {
        // Si no hay usuario y no está en login, redirigir al login
        if (this.router.url !== '/login' && this.router.url === '/') {
          this.router.navigate(['/login']);
        } else if (this.router.url !== '/login' && !this.router.url.startsWith('/fiscal')) {
          const currentUrl = this.router.url;
          if (!currentUrl.startsWith('/login')) {
            this.router.navigate(['/login']);
          }
        }
      }
    });
  }
}