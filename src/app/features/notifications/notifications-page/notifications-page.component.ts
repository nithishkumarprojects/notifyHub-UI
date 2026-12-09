import { DatePipe } from '@angular/common';
import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import {
  NotificationCenterService,
  NotificationItem
} from '../../../core/services/notification-center.service';
import { ReminderService } from '../../../core/services/reminder.service';

type NotificationTabFilter = 'ALL' | 'ACTIVE' | 'COMPLETED';

@Component({
  selector: 'app-notifications-page',
  standalone: true,
  imports: [DatePipe],
  templateUrl: './notifications-page.component.html',
  styleUrl: './notifications-page.component.css'
})
export class NotificationsPageComponent implements OnInit {
  private readonly notificationService = inject(NotificationCenterService);
  private readonly reminderService = inject(ReminderService);
  private readonly router = inject(Router);

  readonly notifications = signal<NotificationItem[]>([]);
  readonly isLoading = signal<boolean>(false);
  readonly error = signal<string | null>(null);
  readonly busyId = signal<number | null>(null);
  readonly deletingReminderId = signal<number | null>(null);

  readonly activeFilter = signal<NotificationTabFilter>('ALL');
  readonly categoryFilter = signal<string>('ALL');
  readonly searchQuery = signal<string>('');

  readonly categorySummary = computed(() => {
    const counts = new Map<string, number>();
    for (const item of this.notifications()) {
      counts.set(item.category, (counts.get(item.category) ?? 0) + 1);
    }
    return Array.from(counts.entries())
      .map(([name, count]) => ({ name, count }))
      .sort((a, b) => b.count - a.count);
  });

  readonly filteredNotifications = computed(() => {
    const filter = this.activeFilter();
    const category = this.categoryFilter();
    const query = this.searchQuery().trim().toLowerCase();

    return this.notifications().filter(item => {
      const completed = this.isCompleted(item);
      if (filter === 'ACTIVE' && completed) {
        return false;
      }
      if (filter === 'COMPLETED' && !completed) {
        return false;
      }
      if (category !== 'ALL' && item.category !== category) {
        return false;
      }
      if (query) {
        const matchesTitle = item.title.toLowerCase().includes(query);
        const matchesCat = item.category.toLowerCase().includes(query);
        return matchesTitle || matchesCat;
      }
      return true;
    });
  });

  readonly activeCount = computed(
    () => this.notifications().filter(n => !this.isCompleted(n)).length
  );

  readonly completedCount = computed(
    () => this.notifications().filter(n => this.isCompleted(n)).length
  );

  ngOnInit(): void {
    this.loadNotifications();
  }

  loadNotifications(): void {
    this.isLoading.set(true);
    this.error.set(null);

    this.notificationService.getNotifications().subscribe({
      next: items => {
        this.notifications.set(items);
        this.isLoading.set(false);
      },
      error: () => {
        this.isLoading.set(false);
        this.error.set('Could not load notifications from backend.');
      }
    });
  }

  isCompleted(item: NotificationItem): boolean {
    return item.status === 'COMPLETED';
  }

  getDisplayStatus(item: NotificationItem): string {
    if (item.status === 'COMPLETED') {
      return 'COMPLETED';
    }
    if (item.status === 'PENDING') {
      return 'ACTIVE';
    }
    return item.status;
  }

  editReminder(reminderId: number): void {
    void this.router.navigate(['/reminders/edit', reminderId]);
  }

  markDone(id: number, event: Event): void {
    event.stopPropagation();
    this.busyId.set(id);
    this.notificationService.acknowledge(id).subscribe({
      next: updated => {
        this.notifications.update(list =>
          list.map(item => (item.id === id ? updated : item))
        );
        this.busyId.set(null);
      },
      error: () => {
        this.busyId.set(null);
        this.error.set('Failed to mark notification as done.');
      }
    });
  }

  snooze(id: number, event: Event): void {
    event.stopPropagation();
    this.busyId.set(id);
    this.notificationService.snooze(id).subscribe({
      next: updated => {
        this.notifications.update(list =>
          list.map(item => (item.id === id ? updated : item))
        );
        this.busyId.set(null);
      },
      error: () => {
        this.busyId.set(null);
        this.error.set('Failed to snooze notification.');
      }
    });
  }

  deleteReminder(reminderId: number, event: Event): void {
    event.stopPropagation();
    this.deletingReminderId.set(reminderId);
    this.reminderService.deleteReminder(reminderId).subscribe({
      next: () => {
        this.notifications.update(list =>
          list.filter(item => item.reminderId !== reminderId)
        );
        this.deletingReminderId.set(null);
      },
      error: () => {
        this.deletingReminderId.set(null);
        this.error.set('Failed to delete reminder.');
      }
    });
  }
}
