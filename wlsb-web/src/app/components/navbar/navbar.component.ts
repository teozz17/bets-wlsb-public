import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Router, RouterModule } from '@angular/router'; // Agregado RouterModule para routerLinkActive
import { UserService } from '../../services/user.service';
import { WalletService } from '../../services/wallet.service';
import { User } from '../../models/user';
import { combineLatest } from 'rxjs';

@Component({
  selector: 'app-navbar',
  standalone: true,
  imports: [CommonModule, RouterModule], // Importante importar RouterModule
  templateUrl: './navbar.component.html',
  styleUrl: './navbar.component.scss'
})
export class NavbarComponent implements OnInit {
  user: User | null = null;
  balance: number = 0;

  constructor(
    private userService: UserService,
    private walletService: WalletService,
    private router: Router
  ) {}

  ngOnInit(): void {
    combineLatest([
      this.userService.getCurrentUser(),
      this.walletService.balance$
    ]).subscribe(([user, walletBalance]) => {
      if (user) {
        const userRole = user.role || (user as any).roles?.[0] || 'user';
        this.user = { ...user, role: userRole };
        
        if (userRole !== 'fiscal') {
          this.balance = typeof walletBalance === 'number' ? walletBalance : parseFloat(String(walletBalance || 0));
        } else {
          this.balance = 0;
        }
      } else {
        this.user = null;
        this.balance = 0;
      }
    });
  }

  navigateToHome(): void {
    this.router.navigate(['/events']);
  }

  // NUEVO MÉTODO
  navigateToBets(): void {
    this.router.navigate(['/bets']);
  }

  navigateToBalance(): void {
    this.router.navigate(['/balance']);
  }

  navigateToFiscalDashboard(): void {
    this.router.navigate(['/fiscal/dashboard']);
  }

  isFiscal(): boolean {
    if (!this.user) return false;
    const userRole = this.user.role || (this.user as any).roles?.[0];
    return userRole === 'fiscal';
  }

  logout(): void {
    this.userService.logout();
    this.router.navigate(['/login']);
  }
}