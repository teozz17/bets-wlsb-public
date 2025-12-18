import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FiscalService, WeeklyReportData } from '../../services/fiscal.service';

@Component({
  selector: 'app-fiscal-reports',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './fiscal-reports.component.html',
  styleUrl: './fiscal-reports.component.scss'
})
export class FiscalReportsComponent implements OnInit {
  weeklyReport: WeeklyReportData | null = null;
  loading: boolean = false;
  generating: boolean = false;
  errorMessage: string = '';
  successMessage: string = '';
  showConfirmModal: boolean = false;

  constructor(private fiscalService: FiscalService) {}

  ngOnInit(): void {
    // No cargamos automáticamente el reporte
    // El fiscal debe generarlo cuando lo necesite
  }

  openConfirmModal(): void {
    this.showConfirmModal = true;
    this.errorMessage = '';
    this.successMessage = '';
  }

  closeConfirmModal(): void {
    this.showConfirmModal = false;
  }

  confirmGenerateReport(): void {
    this.generating = true;
    this.errorMessage = '';
    this.successMessage = '';
    this.closeConfirmModal();

    this.fiscalService.generateWeeklyReport().subscribe({
      next: (response) => {
        console.log('✅ Reporte generado:', response);
        this.weeklyReport = response.data;
        this.successMessage = 'Reporte semanal generado y enviado a Slack exitosamente';
        this.generating = false;
        setTimeout(() => this.successMessage = '', 5000);
      },
      error: (error) => {
        console.error('❌ Error generando reporte:', error);
        this.errorMessage = error.error?.error || 'Error al generar el reporte semanal';
        this.generating = false;
      }
    });
  }

  formatCurrency(value: number): string {
    return new Intl.NumberFormat('es-UY', {
      style: 'currency',
      currency: 'USD'
    }).format(value);
  }

  formatProfitability(value: number): string {
    return this.formatCurrency(value);
  }
}