import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

export type RecurrenceType = 'HOURLY' | 'DAILY' | 'WEEKLY' | 'MONTHLY' | 'YEARLY';

export interface CreateReminderPayload {
  title: string;
  description?: string | null;
  category: string;
  customCategory?: string | null;
  scheduledAt: string;
  timezone: string;
  channel: 'MOBILE_PUSH' | 'EMAIL';
  isRecurring: boolean;
  recurrenceType?: RecurrenceType | null;
  recurrenceInterval?: number | null;
  snoozeMinutes?: number | null;
}

export interface ReminderResponse {
  id: number;
  title: string;
  description: string | null;
  category: string;
  channel: 'MOBILE_PUSH' | 'EMAIL';
  scheduledAt: string;
  nextTriggerAt: string | null;
  timezone: string;
  isRecurring: boolean;
  recurrenceType: RecurrenceType | null;
  recurrenceInterval: number | null;
  snoozeMinutes: number;
  status: 'ACTIVE' | 'COMPLETED' | 'CANCELLED';
  createdAt: string;
}

@Injectable({
  providedIn: 'root'
})
export class ReminderService {
  private readonly http = inject(HttpClient);
  private readonly apiUrl = 'http://localhost:8085/api/v1/reminders';

  createReminder(payload: CreateReminderPayload): Observable<ReminderResponse> {
    return this.http.post<ReminderResponse>(this.apiUrl, payload);
  }

  getReminders(): Observable<ReminderResponse[]> {
    return this.http.get<ReminderResponse[]>(this.apiUrl);
  }

  getReminderById(id: number): Observable<ReminderResponse> {
    return this.http.get<ReminderResponse>(`${this.apiUrl}/${id}`);
  }

  updateReminder(id: number, payload: CreateReminderPayload): Observable<ReminderResponse> {
    return this.http.put<ReminderResponse>(`${this.apiUrl}/${id}`, payload);
  }

  deleteReminder(id: number): Observable<void> {
    return this.http.delete<void>(`${this.apiUrl}/${id}`);
  }
}
