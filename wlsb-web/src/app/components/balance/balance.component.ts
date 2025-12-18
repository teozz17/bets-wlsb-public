import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Router } from '@angular/router';
import { WalletService } from '../../services/wallet.service';
import { UserService } from '../../services/user.service';
import { Observable } from 'rxjs';

@Component({
  selector: 'app-balance',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './balance.component.html',
  styleUrl: './balance.component.scss'
})
export class BalanceComponent implements OnInit {
  balance$: Observable<number>;
  user$: Observable<any>;

  constructor(
    private walletService: WalletService,
    private userService: UserService,
    private router: Router
  ) {
    // Conectamos directamente los observables para que el HTML se actualice solo
    this.balance$ = this.walletService.balance$;
    this.user$ = this.userService.getCurrentUser();
  }

  ngOnInit(): void {
    // Al entrar, pedimos el dato más fresco al backend
    this.walletService.refreshBalance();
  }

  deposit(): void {
    this.router.navigate(['/deposit']);
  }

  goBack(): void {
    this.router.navigate(['/events']);
  }
}