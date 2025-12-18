import { Routes } from '@angular/router';

export const routes: Routes = [
  {
    path: '',
    redirectTo: '/login',
    pathMatch: 'full'
  },
  {
    path: 'login',
    loadComponent: () => import('./components/login/login.component').then(m => m.LoginComponent)
  },
  {
    path: 'events',
    loadComponent: () => import('./components/events/events.component').then(m => m.EventsComponent)
  },
  {
    path: 'bet/:id',
    loadComponent: () => import('./components/bet/bet.component').then(m => m.BetComponent)
  },
  {
    path: 'balance',
    loadComponent: () => import('./components/balance/balance.component').then(m => m.BalanceComponent)
  },
  {
    path: 'deposit',
    loadComponent: () => import('./components/deposit/deposit.component').then(m => m.DepositComponent)
  },
  {
    path: 'bets',
    loadComponent: () => import('./components/bets/bets.component').then(m => m.BetsComponent)
  },
  {
    path: 'fiscal',
    children: [
      {
        path: 'dashboard',
        loadComponent: () => import('./components/fiscal-dashboard/fiscal-dashboard.component').then(m => m.FiscalDashboardComponent)
      },
      {
        path: 'criteria',
        loadComponent: () => import('./components/fiscal-criteria/fiscal-criteria.component').then(m => m.FiscalCriteriaComponent)
      },
      {
        path: 'results',
        loadComponent: () => import('./components/fiscal-results/fiscal-results.component').then(m => m.FiscalResultsComponent)
      },
      {
        path: 'reports',
        loadComponent: () => import('./components/fiscal-reports/fiscal-reports.component').then(m => m.FiscalReportsComponent)
      },
      {
        path: 'create-fiscal',
        loadComponent: () => import('./components/create-fiscal/create-fiscal.component').then(m => m.CreateFiscalComponent)
      }
    ]
  }
];