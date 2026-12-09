import { Component, inject } from '@angular/core';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { AuthService } from './core/services/auth.service';
import { PushNotificationService } from './core/services/push-notification.service';
import { NotificationCenterComponent } from './features/notifications/notification-center/notification-center.component';

@Component({
  selector: 'app-root',
  standalone: true,
  imports: [RouterOutlet, RouterLink, RouterLinkActive, NotificationCenterComponent],
  templateUrl: './app.html',
  styleUrl: './app.css'
})
export class App {
  readonly pushService = inject(PushNotificationService);
  readonly authService = inject(AuthService);
}
