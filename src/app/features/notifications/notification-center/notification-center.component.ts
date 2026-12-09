import { DatePipe } from '@angular/common';
import {
  Component,
  HostListener,
  OnInit,
  computed,
  effect,
  inject,
  signal
} from '@angular/core';
import { NotificationCenterService } from '../../../core/services/notification-center.service';
import { PushNotificationService } from '../../../core/services/push-notification.service';

@Component({
  selector: 'app-notification-center',
  standalone: true,
  imports: [DatePipe],
  templateUrl: './notification-center.component.html',
  styleUrl: './notification-center.component.css'
})
export class NotificationCenterComponent implements OnInit {
  private readonly notificationService = inject(NotificationCenterService);
  private readonly pushService = inject(PushNotificationService);

  readonly isOpen = signal<boolean>(false);
  readonly isLoading = signal<boolean>(false);
  readonly error = signal<string | null>(null);
  readonly notifications = this.notificationService.notifications;
  readonly busyId = signal<number | null>(null);

  readonly unresolvedNotifications = computed(() =>
    this.notifications().filter(n => n.status === 'PENDING')
  );

  readonly unresolvedCount = computed(() => this.unresolvedNotifications().length);

  constructor() {
    effect(() => {
      const incoming = this.pushService.foregroundNotification();
      if (incoming) {
        this.loadNotifications();
      }
    });
  }

  ngOnInit(): void {
    this.loadNotifications();
  }

  @HostListener('document:click')
  closePanel(): void {
    this.isOpen.set(false);
  }

  togglePanel(event: Event): void {
    event.stopPropagation();
    const next = !this.isOpen();
    this.isOpen.set(next);
    if (next) {
      this.loadNotifications();
    }
  }

  loadNotifications(): void {
    this.isLoading.set(true);
    this.error.set(null);

    this.notificationService.getNotifications().subscribe({
      next: () => {
        this.isLoading.set(false);
      },
      error: () => {
        this.isLoading.set(false);
        this.error.set('Could not load notifications from backend.');
      }
    });
  }

  markDone(id: number): void {
    this.busyId.set(id);
    this.notificationService.acknowledge(id).subscribe({
      next: () => {
        this.busyId.set(null);
      },
      error: () => {
        this.busyId.set(null);
        this.error.set('Failed to acknowledge notification.');
      }
    });
  }

  snooze(id: number): void {
    this.busyId.set(id);
    this.notificationService.snooze(id).subscribe({
      next: () => {
        this.busyId.set(null);
      },
      error: () => {
        this.busyId.set(null);
        this.error.set('Failed to snooze notification.');
      }
    });
  }
}
