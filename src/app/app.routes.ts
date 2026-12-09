import { Routes } from '@angular/router';
import { authGuard } from './core/guards/auth.guard';
import { LoginComponent } from './features/auth/login/login.component';
import { DashboardComponent } from './features/dashboard/dashboard.component';
import { NotificationsPageComponent } from './features/notifications/notifications-page/notifications-page.component';
import { CreateReminderComponent } from './features/reminders/create-reminder/create-reminder.component';

export const routes: Routes = [
  { path: 'login', component: LoginComponent },
  { path: '', component: DashboardComponent, canActivate: [authGuard] },
  { path: 'notifications', component: NotificationsPageComponent, canActivate: [authGuard] },
  { path: 'reminders/new', component: CreateReminderComponent, canActivate: [authGuard] },
  { path: 'reminders/edit/:id', component: CreateReminderComponent, canActivate: [authGuard] },
  { path: '**', redirectTo: '' }
];
