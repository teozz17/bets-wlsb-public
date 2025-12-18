import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { FiscalService, DynamicRule } from '../../services/fiscal.service';
import { Router } from '@angular/router';

@Component({
  selector: 'app-fiscal-criteria',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './fiscal-criteria.component.html',
  styleUrl: './fiscal-criteria.component.scss'
})
export class FiscalCriteriaComponent implements OnInit {
  rules: DynamicRule[] = [];
  loading: boolean = false;
  errorMessage: string = '';
  successMessage: string = '';

  // Modal para crear/editar regla
  showModal: boolean = false;
  editingRule: DynamicRule | null = null;
  confirmDeleteId: number | null = null;
  showDeleteModal: boolean = false;
  
  newRule: Partial<DynamicRule> = {
    field_path: '',
    operator: 'GREATER_THAN' as DynamicRule['operator'],
    value: '',
    error_message: '',
    is_active: true
  };

  operators = [
    { value: 'GREATER_THAN', label: 'Mayor que' },
    { value: 'LESS_THAN', label: 'Menor que' },
    { value: 'EQUALS', label: 'Igual a' },
    { value: 'NOT_EQUALS', label: 'Diferente de' },
    { value: 'CONTAINS', label: 'Contiene' }
  ];

  commonFields = [
    { value: 'championship', label: 'Campeonato / Liga' },
    { value: 'computed_multiplication', label: 'Multiplicación de dividendos' },
    { value: 'computed_max_dividend', label: 'Dividendo máximo' }
  ];

  constructor(
    private fiscalService: FiscalService,
    private router: Router
  ) {}

  ngOnInit(): void {
    this.loadRules();
  }

  loadRules(): void {
    this.loading = true;
    this.errorMessage = '';
    
    this.fiscalService.getCriteria().subscribe({
      next: (rules) => {
        this.rules = rules;
        this.loading = false;
      },
      error: (error) => {
        console.error('Error cargando criterios:', error);
        this.errorMessage = 'Error al cargar los criterios';
        this.loading = false;
      }
    });
  }

  openDeleteModal(ruleId: number): void {
    this.confirmDeleteId = ruleId;
    this.showDeleteModal = true;
    this.errorMessage = '';
    this.successMessage = '';
  }

  closeDeleteModal(): void {
    this.showDeleteModal = false;
    this.confirmDeleteId = null;
  }

  confirmDelete(): void {
    if (!this.confirmDeleteId) return;

    this.loading = true;
    this.fiscalService.deleteRule(this.confirmDeleteId).subscribe({
      next: () => {
        this.successMessage = 'Regla eliminada correctamente';
        this.loadRules();
        this.loading = false;
        this.closeDeleteModal();
        setTimeout(() => this.successMessage = '', 3000);
      },
      error: (error) => {
        console.error('Error eliminando regla:', error);
        this.errorMessage = error.error?.error || 'Error al eliminar la regla';
        this.loading = false;
        this.closeDeleteModal();
      }
    });
  }

  openCreateModal(): void {
    this.editingRule = null;
    this.newRule = {
      field_path: '',
      operator: 'GREATER_THAN' as DynamicRule['operator'],
      value: '',
      error_message: '',
      is_active: true
    };
    this.showModal = true;
    this.errorMessage = '';
    this.successMessage = '';
  }

  openEditModal(rule: DynamicRule): void {
    this.editingRule = rule;
    this.newRule = { ...rule };
    this.showModal = true;
    this.errorMessage = '';
    this.successMessage = '';
  }

  closeModal(): void {
    this.showModal = false;
    this.editingRule = null;
    this.errorMessage = '';
  }

  saveRule(): void {
    if (!this.newRule.field_path || !this.newRule.value || !this.newRule.error_message) {
      this.errorMessage = 'Por favor completa todos los campos';
      return;
    }

    this.loading = true;
    this.errorMessage = '';
    this.successMessage = '';

    if (this.editingRule?.id) {
      // Actualizar regla existente
      this.fiscalService.updateRule(this.editingRule.id, this.newRule).subscribe({
        next: () => {
          this.successMessage = 'Regla actualizada correctamente';
          this.loadRules();
          this.closeModal();
          this.loading = false;
          setTimeout(() => this.successMessage = '', 3000);
        },
        error: (error) => {
          console.error('Error actualizando regla:', error);
          this.errorMessage = error.error?.error || 'Error al actualizar la regla';
          this.loading = false;
        }
      });
    } else {
      // Crear nueva regla
      this.fiscalService.createRule(this.newRule as Omit<DynamicRule, 'id' | 'created_at' | 'updated_at'>).subscribe({
        next: () => {
          this.successMessage = 'Regla creada correctamente';
          this.loadRules();
          this.closeModal();
          this.loading = false;
          setTimeout(() => this.successMessage = '', 3000);
        },
        error: (error) => {
          console.error('Error creando regla:', error);
          this.errorMessage = error.error?.error || 'Error al crear la regla';
          this.loading = false;
        }
      });
    }
  }

  toggleRuleStatus(rule: DynamicRule): void {
    if (!rule.id) return;

    this.loading = true;
    this.fiscalService.updateRule(rule.id, { is_active: !rule.is_active }).subscribe({
      next: () => {
        this.loadRules();
        this.loading = false;
      },
      error: (error) => {
        console.error('Error actualizando estado:', error);
        this.errorMessage = error.error?.error || 'Error al actualizar el estado';
        this.loading = false;
      }
    });
  }

  getOperatorLabel(operator: string): string {
    const op = this.operators.find(o => o.value === operator);
    return op ? op.label : operator;
  }

  isCustomField(): boolean {
    return !!(this.newRule.field_path && !this.commonFields.some(f => f.value === this.newRule.field_path));
  }
}