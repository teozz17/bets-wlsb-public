import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { FiscalService } from '../../services/fiscal.service';

@Component({
  selector: 'app-create-fiscal',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './create-fiscal.component.html',
  styleUrl: './create-fiscal.component.scss'
})
export class CreateFiscalComponent implements OnInit {
  email: string = '';
  password: string = '';
  confirmPassword: string = '';
  name: string = '';
  loading: boolean = false;
  errorMessage: string = '';
  successMessage: string = '';

  constructor(
    private fiscalService: FiscalService,
    private router: Router
  ) {}

  ngOnInit(): void {}

  onSubmit(): void {
    this.errorMessage = '';
    this.successMessage = '';

    // Validaciones
    if (!this.email || !this.email.includes('@')) {
      this.errorMessage = 'Por favor ingresa un email válido';
      return;
    }

    if (!this.password || this.password.length < 6) {
      this.errorMessage = 'La contraseña debe tener al menos 6 caracteres';
      return;
    }

    if (this.password !== this.confirmPassword) {
      this.errorMessage = 'Las contraseñas no coinciden';
      return;
    }

    this.loading = true;

    this.fiscalService.createFiscal(
      this.email,
      this.password,
      this.name || undefined
    ).subscribe({
      next: (response) => {
        console.log('✅ Fiscal creado exitosamente:', response);
        this.successMessage = `Fiscal ${response.fiscal.email} creado exitosamente`;
        this.loading = false;
        
        // Limpiar formulario
        this.email = '';
        this.password = '';
        this.confirmPassword = '';
        this.name = '';

        // Redirigir después de 2 segundos
        setTimeout(() => {
          this.router.navigate(['/fiscal/dashboard']);
        }, 2000);
      },
      error: (error) => {
        console.error('❌ Error creando fiscal:', error);
        this.errorMessage = error.error?.error || 'Error al crear el fiscal. Por favor intenta nuevamente.';
        this.loading = false;
      }
    });
  }

  cancel(): void {
    this.router.navigate(['/fiscal/dashboard']);
  }
}

