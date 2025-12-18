import { Injectable } from '@angular/core';
import { BehaviorSubject, Observable } from 'rxjs';
import { HttpClient } from '@angular/common/http';
import { tap, catchError } from 'rxjs/operators';
import { of } from 'rxjs';
import { environment } from '../../environments/environment';

export interface WalletResponse {
  balance: number;
  currency: string;
}

@Injectable({
  providedIn: 'root'
})
export class WalletService {
  private balanceSubject = new BehaviorSubject<number>(0);
  public balance$ = this.balanceSubject.asObservable();
  private readonly API_URL = `${environment.apiUrl}/wallet`;

  constructor(private http: HttpClient) {
    this.refreshBalance();
  }


  refreshBalance(): void {
    const token = localStorage.getItem('wlsb_token');
    if (!token) {
      const saved = parseFloat(localStorage.getItem('wlsb_wallet_balance') || '0');
      this.balanceSubject.next(saved);
      return;
    }

    this.http.get<WalletResponse>(`${this.API_URL}/me`).pipe(
      tap((data) => {
        const balanceNum = typeof data.balance === 'number' ? data.balance : parseFloat(String(data.balance || 0));
        this.balanceSubject.next(balanceNum);
        localStorage.setItem('wlsb_wallet_balance', balanceNum.toString());
      }),
      catchError((err) => {
        console.error('Error cargando wallet desde backend:', err);
        const saved = parseFloat(localStorage.getItem('wlsb_wallet_balance') || '0');
        this.balanceSubject.next(saved);
        return of(null);
      })
    ).subscribe();
  }


  getBalanceValue(): number {
    return this.balanceSubject.value;
  }


  updateBalance(amount: number): void {
    this.refreshBalance();
  }

  deposit(amount: number, cardDetails: {number: string, cvv: string, expirationDate: string, cardholderName: string}): Observable<{ message: string; newBalance: number }> {
    return this.http.post<{ message: string; newBalance: number }>(`${this.API_URL}/deposit`, {
      amount: amount,
      cardDetails: cardDetails
    }).pipe(
      tap((response) => {
        this.balanceSubject.next(response.newBalance);
        localStorage.setItem('wlsb_wallet_balance', response.newBalance.toString());
      })
    );
  }
}