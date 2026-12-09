import { HttpClient } from '@angular/common/http';
import { Injectable, inject, signal } from '@angular/core';
import { Observable, tap } from 'rxjs';

export interface NotificationItem {
  id: number;
  reminderId: number;
  title: string;
  description: string | null;
  category: string;
  channel: 'MOBILE_PUSH' | 'EMAIL';
  status: 'PENDING' | 'COMPLETED' | 'FAILED';
  attemptCount: number;
  nextAttemptAt: string | null;
  triggeredAt: string;
  acknowledgedAt: string | null;
  lastError: string | null;
  snoozeMinutes: number;
}

@Injectable({
  providedIn: 'root'
})
export class NotificationCenterService {
  private readonly http = inject(HttpClient);
  private readonly apiUrl = 'http://localhost:8085/api/v1/notifications';

  readonly notifications = signal<NotificationItem[]>([]);

  getNotifications(): Observable<NotificationItem[]> {
    return this.http
      .get<NotificationItem[]>(this.apiUrl)
      .pipe(tap(items => this.notifications.set(items)));
  }

  acknowledge(id: number): Observable<NotificationItem> {
    return this.http.post<NotificationItem>(`${this.apiUrl}/${id}/acknowledge`, {}).pipe(
      tap(updated =>
        this.notifications.update(list =>
          list.map(item => (item.id === id ? updated : item))
        )
      )
    );
  }

  snooze(id: number, snoozeMinutes?: number): Observable<NotificationItem> {
    const body = snoozeMinutes ? { snoozeMinutes } : {};
    return this.http.post<NotificationItem>(`${this.apiUrl}/${id}/snooze`, body).pipe(
      tap(updated =>
        this.notifications.update(list =>
          list.map(item => (item.id === id ? updated : item))
        )
      )
    );
  }
}
