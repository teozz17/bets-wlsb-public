import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { WalletService } from '../../services/wallet.service';
import { CardPayment } from '../../models/payment';

@Component({
  selector: 'app-deposit',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './deposit.component.html',
  styleUrl: './deposit.component.scss'
})
export class DepositComponent implements OnInit {
  cardInfo: CardPayment = {
    number: '',
    cardholderName: '',
    expirationDate: '',
    cvv: ''
  };
  
  amount: number | null = null;
  loading: boolean = false;
  errorMessage: string = '';
  successMessage: string = '';
  
  // NUEVO: Controla si la tarjeta está dada vuelta
  isCardFlipped: boolean = false;

  constructor(
    private walletService: WalletService,
    private router: Router
  ) {}

  ngOnInit(): void {}

  // --- FORMATTERS (UX) ---
  
  formatCardNumber(): void {
    const cardNumber = this.cardInfo.number.replace(/\s/g, '');
    // Limita a 16 dígitos reales + espacios
    if (cardNumber.length <= 16) {
      // Agrega espacio cada 4 dígitos visualmente
      this.cardInfo.number = cardNumber.replace(/(.{4})/g, '$1 ').trim();
    }
  }

  formatExpiration(): void {
    let exp = this.cardInfo.expirationDate.replace(/\D/g, '');
    if (exp.length >= 2) {
      exp = exp.substring(0, 2) + '/' + exp.substring(2, 4);
    }
    this.cardInfo.expirationDate = exp;
  }

  // --- LÓGICA DE PAGO ---

  processPayment(): void {
    this.errorMessage = '';
    this.successMessage = '';

    if(this.amount)
    if (this.amount <= 0) {
      this.errorMessage = 'El monto debe ser mayor a 0';
      return;
    }

    if(this.amount)
    if (this.amount > 10000) {
      this.errorMessage = 'No se puede cargar mas de 10 mil';
      return;
    }

    if (!this.isFormValid()) {
      this.errorMessage = 'Por favor completa todos los campos correctamente';
      return;
    }

    this.loading = true;

    const cardDetails = {
      number: this.cardInfo.number.replace(/\s/g, ''),
      cardholderName: this.cardInfo.cardholderName,
      expirationDate: this.cardInfo.expirationDate,
      cvv: this.cardInfo.cvv
    };

    if(this.amount)
    this.walletService.deposit(this.amount, cardDetails).subscribe({
      next: (depositResponse) => {
        this.loading = false;
        this.successMessage = depositResponse.message || 'Depósito realizado exitosamente';
        this.walletService.refreshBalance();
        setTimeout(() => {
          this.router.navigate(['/balance']);
        }, 2000);
      },
      error: (error) => {
        this.loading = false;
        console.error('Error al depositar:', error);
        this.errorMessage = error.error?.error || error.error?.message || 'Error al procesar el depósito.';
      }
    });
  }

  // --- VALIDACIONES ---

  private isFormValid(): boolean {
    return (
      this.isValidCardNumber(this.cardInfo.number) &&
      this.cardInfo.cardholderName.trim().length > 0 &&
      this.isValidExpiration(this.cardInfo.expirationDate) &&
      this.isValidCvv(this.cardInfo.cvv)
    );
  }

  private isValidCardNumber(number: string): boolean {
    const cleanNumber = number.replace(/\s/g, '');
    return /^\d{16}$/.test(cleanNumber);
  }

  private isValidExpiration(date: string): boolean {
    const regex = /^(0[1-9]|1[0-2])\/\d{2}$/;
    if (!regex.test(date)) return false;

    const [month, year] = date.split('/');
    const expDate = new Date(2000 + parseInt(year), parseInt(month) - 1);
    expDate.setMonth(expDate.getMonth() + 1);
    expDate.setDate(0); 

    const today = new Date();
    today.setHours(0, 0, 0, 0);

    return expDate >= today;
  }

  private isValidCvv(cvv: string): boolean {
    return /^\d{3,4}$/.test(cvv);
  }

  cancel(): void {
    this.router.navigate(['/balance']);
  }
}