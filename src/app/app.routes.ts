import { Routes } from '@angular/router';

export const routes: Routes = [
  {
    path: '',
    loadComponent: () => import('./features/home/home').then((m) => m.Home),
  },
  {
    path: 'block/:id/setup',
    loadComponent: () => import('./features/block-setup/block-setup').then((m) => m.BlockSetup),
  },
  {
    path: 'block/:id/week',
    loadComponent: () =>
      import('./features/week-designer/week-designer').then((m) => m.WeekDesigner),
  },
  {
    path: 'block/:id/view',
    loadComponent: () => import('./features/block-view/block-view').then((m) => m.BlockView),
  },
  {
    path: 'block/:id/export',
    loadComponent: () => import('./features/export-view/export-view').then((m) => m.ExportView),
  },
  // Stripe redirects back here after Checkout. `data` is bound to the
  // component's `outcome` input by withComponentInputBinding().
  {
    path: 'donate/thanks',
    loadComponent: () => import('./features/donate/donate-result').then((m) => m.DonateResult),
    data: { outcome: 'thanks' },
  },
  {
    path: 'donate/cancel',
    loadComponent: () => import('./features/donate/donate-result').then((m) => m.DonateResult),
    data: { outcome: 'cancel' },
  },
  { path: '**', redirectTo: '' },
];
