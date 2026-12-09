import { Component, HostListener, OnInit, computed, inject, signal } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import {
  CreateReminderPayload,
  RecurrenceType,
  ReminderResponse,
  ReminderService
} from '../../../core/services/reminder.service';

type ScheduleMode = 'INTRA_DAY' | 'CUSTOM_DATE';
type DropdownType = 'category' | 'recurrence' | 'snooze' | null;
type RecurrenceSelection = 'NONE' | RecurrenceType;
type NotificationChannel = 'MOBILE_PUSH' | 'EMAIL';

interface CategoryOption {
  label: string;
  icon: string;
}

interface SnoozeOption {
  label: string;
  minutes: number;
}

interface RecurrenceOption {
  value: RecurrenceSelection;
  label: string;
  icon: string;
}

interface CalendarDay {
  day: number;
  dateStr: string;
  inMonth: boolean;
  isToday: boolean;
  isPast: boolean;
}

interface ClockDialItem {
  value: number;
  label: string;
  x: number;
  y: number;
}

@Component({
  selector: 'app-create-reminder',
  standalone: true,
  templateUrl: './create-reminder.component.html',
  styleUrl: './create-reminder.component.css'
})
export class CreateReminderComponent implements OnInit {
  private readonly reminderService = inject(ReminderService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);

  // Edit mode
  editingReminderId = signal<number | null>(null);
  isEditMode = computed(() => this.editingReminderId() !== null);
  isLoadingReminder = signal<boolean>(false);

  // Form fields & submission state
  title = signal<string>('');
  description = signal<string>('');
  formSubmitted = signal<boolean>(false);
  isSubmitting = signal<boolean>(false);
  submitSuccess = signal<string | null>(null);
  submitError = signal<string | null>(null);

  // Schedule mode
  scheduleMode = signal<ScheduleMode>('INTRA_DAY');

  // Category & custom category ("Other")
  categories: CategoryOption[] = [
    { label: 'Personal', icon: 'person' },
    { label: 'Finance', icon: 'account_balance_wallet' },
    { label: 'Work', icon: 'work' },
    { label: 'Health', icon: 'favorite' },
    { label: 'Travel', icon: 'flight' },
    { label: 'Education', icon: 'school' },
    { label: 'Shopping', icon: 'shopping_bag' },
    { label: 'Other', icon: 'more_horiz' }
  ];
  selectedCategory = signal<string>('Personal');
  customCategory = signal<string>('');
  customCategoryTouched = signal<boolean>(false);

  isOtherCategory = computed(() => this.selectedCategory() === 'Other');
  isCustomCategoryInvalid = computed(
    () =>
      this.isOtherCategory() &&
      (this.customCategoryTouched() || this.formSubmitted()) &&
      !this.customCategory().trim()
  );
  selectedCategoryIcon = computed(
    () => this.categories.find(c => c.label === this.selectedCategory())?.icon ?? 'label'
  );

  // Recurrence (simplified to HOURLY | DAILY | WEEKLY | MONTHLY | YEARLY)
  recurrenceOptions: RecurrenceOption[] = [
    { value: 'NONE', label: 'Does not repeat (One-time)', icon: 'event_available' },
    { value: 'HOURLY', label: 'Hourly', icon: 'schedule' },
    { value: 'DAILY', label: 'Daily', icon: 'today' },
    { value: 'WEEKLY', label: 'Weekly', icon: 'date_range' },
    { value: 'MONTHLY', label: 'Monthly', icon: 'calendar_month' },
    { value: 'YEARLY', label: 'Yearly', icon: 'event_repeat' }
  ];
  recurrenceSelection = signal<RecurrenceSelection>('NONE');
  recurrenceInterval = signal<number>(1);
  readonly hourlyChoices = [1, 2, 6, 12];

  selectedRecurrenceOption = computed(
    () =>
      this.recurrenceOptions.find(r => r.value === this.recurrenceSelection()) ??
      this.recurrenceOptions[0]
  );

  recurrenceUnitLabel = computed(() => {
    const n = this.recurrenceInterval();
    switch (this.recurrenceSelection()) {
      case 'HOURLY':
        return n === 1 ? 'hour' : 'hours';
      case 'DAILY':
        return n === 1 ? 'day' : 'days';
      case 'WEEKLY':
        return n === 1 ? 'week' : 'weeks';
      case 'MONTHLY':
        return n === 1 ? 'month' : 'months';
      case 'YEARLY':
        return n === 1 ? 'year' : 'years';
      default:
        return '';
    }
  });

  // Single Notification Channel (Radio: Mobile Push OR Email)
  notificationChannel = signal<NotificationChannel>('MOBILE_PUSH');

  // Snooze (5 mins default for INTRA_DAY, 1 day default for CUSTOM_DATE)
  private readonly allSnoozeOptions: SnoozeOption[] = [
    { label: '1 minute', minutes: 1 },
    { label: '5 minutes', minutes: 5 },
    { label: '15 minutes', minutes: 15 },
    { label: '30 minutes', minutes: 30 },
    { label: '1 hour', minutes: 60 },
    { label: '2 hours', minutes: 120 },
    { label: '3 hours', minutes: 180 },
    { label: '6 hours', minutes: 360 },
    { label: '12 hours', minutes: 720 },
    { label: '1 day', minutes: 1440 },
    { label: '2 days', minutes: 2880 },
    { label: '1 week', minutes: 10080 }
  ];

  availableSnoozeOptions = computed(() =>
    this.scheduleMode() === 'INTRA_DAY'
      ? this.allSnoozeOptions.filter(s => s.minutes < 1440)
      : this.allSnoozeOptions
  );

  selectedSnooze = signal<SnoozeOption>({ label: '5 minutes', minutes: 5 });

  // Validation helpers
  isTitleInvalid = computed(
    () => this.formSubmitted() && (!this.title().trim() || this.title().trim().length > 100)
  );
  isTimeMissing = computed(() => this.formSubmitted() && !this.reminderTime());
  isDateMissing = computed(
    () => this.formSubmitted() && this.scheduleMode() === 'CUSTOM_DATE' && !this.reminderDate()
  );

  // Dropdown, Calendar, Clock state
  openDropdown = signal<DropdownType>(null);

  private readonly now = new Date();
  isCalendarOpen = signal<boolean>(false);
  calendarMonth = signal<number>(this.now.getMonth());
  calendarYear = signal<number>(this.now.getFullYear());
  reminderDate = signal<string>('');

  readonly weekDays = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'];
  private readonly monthNames = [
    'January', 'February', 'March', 'April', 'May', 'June',
    'July', 'August', 'September', 'October', 'November', 'December'
  ];

  calendarHeaderLabel = computed(
    () => `${this.monthNames[this.calendarMonth()]} ${this.calendarYear()}`
  );

  calendarDays = computed<CalendarDay[]>(() => {
    const year = this.calendarYear();
    const month = this.calendarMonth();
    const firstDayOfWeek = new Date(year, month, 1).getDay();
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const daysInPrevMonth = new Date(year, month, 0).getDate();

    const todayStr = this.formatDateStr(
      this.now.getFullYear(),
      this.now.getMonth(),
      this.now.getDate()
    );

    const cells: CalendarDay[] = [];

    for (let i = firstDayOfWeek - 1; i >= 0; i--) {
      const day = daysInPrevMonth - i;
      const d = new Date(year, month - 1, day);
      const dateStr = this.formatDateStr(d.getFullYear(), d.getMonth(), d.getDate());
      cells.push({
        day,
        dateStr,
        inMonth: false,
        isToday: dateStr === todayStr,
        isPast: dateStr < todayStr
      });
    }

    for (let day = 1; day <= daysInMonth; day++) {
      const dateStr = this.formatDateStr(year, month, day);
      cells.push({
        day,
        dateStr,
        inMonth: true,
        isToday: dateStr === todayStr,
        isPast: dateStr < todayStr
      });
    }

    const remaining = 42 - cells.length;
    for (let day = 1; day <= remaining; day++) {
      const d = new Date(year, month + 1, day);
      const dateStr = this.formatDateStr(d.getFullYear(), d.getMonth(), d.getDate());
      cells.push({
        day,
        dateStr,
        inMonth: false,
        isToday: dateStr === todayStr,
        isPast: dateStr < todayStr
      });
    }

    return cells;
  });

  // Clock state
  isClockOpen = signal<boolean>(false);
  clockView = signal<'hours' | 'minutes'>('hours');
  clockHour = signal<number>(9);
  clockMinute = signal<number>(0);
  clockPeriod = signal<'AM' | 'PM'>('AM');
  reminderTime = signal<string>('');

  readonly clockHourItems: ClockDialItem[] = Array.from({ length: 12 }, (_, idx) => {
    const val = idx === 0 ? 12 : idx;
    const angle = (idx * 30 - 90) * (Math.PI / 180);
    return {
      value: val,
      label: String(val),
      x: 50 + 38 * Math.cos(angle),
      y: 50 + 38 * Math.sin(angle)
    };
  });

  readonly clockMinuteItems: ClockDialItem[] = Array.from({ length: 12 }, (_, idx) => {
    const val = idx * 5;
    const angle = (idx * 30 - 90) * (Math.PI / 180);
    return {
      value: val,
      label: String(val).padStart(2, '0'),
      x: 50 + 38 * Math.cos(angle),
      y: 50 + 38 * Math.sin(angle)
    };
  });

  clockHandRotation = computed(() => {
    if (this.clockView() === 'hours') {
      return (this.clockHour() % 12) * 30;
    }
    return this.clockMinute() * 6;
  });

  ngOnInit(): void {
    const idParam = this.route.snapshot.paramMap.get('id');
    if (idParam) {
      const id = Number(idParam);
      if (!Number.isNaN(id)) {
        this.editingReminderId.set(id);
        this.loadReminderForEdit(id);
      }
    }
  }

  private loadReminderForEdit(id: number): void {
    this.isLoadingReminder.set(true);
    this.reminderService.getReminderById(id).subscribe({
      next: reminder => {
        this.populateFormFromReminder(reminder);
        this.isLoadingReminder.set(false);
      },
      error: () => {
        this.isLoadingReminder.set(false);
        this.submitError.set('Could not load reminder details for editing.');
      }
    });
  }

  private populateFormFromReminder(r: ReminderResponse): void {
    this.title.set(r.title);
    this.description.set(r.description ?? '');

    const knownCategory = this.categories.some(c => c.label === r.category);
    if (knownCategory) {
      this.selectedCategory.set(r.category);
      this.customCategory.set('');
    } else {
      this.selectedCategory.set('Other');
      this.customCategory.set(r.category);
    }

    const triggerIso = r.nextTriggerAt || r.scheduledAt;
    if (triggerIso) {
      const d = new Date(triggerIso);
      const dateStr = this.formatDateStr(d.getFullYear(), d.getMonth(), d.getDate());
      const todayStr = this.formatDateStr(
        new Date().getFullYear(),
        new Date().getMonth(),
        new Date().getDate()
      );
      this.scheduleMode.set(dateStr === todayStr ? 'INTRA_DAY' : 'CUSTOM_DATE');
      this.reminderDate.set(dateStr);
      this.reminderTime.set(this.formatTimeFromDate(d));
    }

    this.notificationChannel.set(r.channel);

    if (r.isRecurring && r.recurrenceType) {
      this.recurrenceSelection.set(r.recurrenceType);
      this.recurrenceInterval.set(r.recurrenceInterval ?? 1);
    } else {
      this.recurrenceSelection.set('NONE');
      this.recurrenceInterval.set(1);
    }

    const snoozeMatch = this.allSnoozeOptions.find(s => s.minutes === r.snoozeMinutes);
    if (snoozeMatch) {
      this.selectedSnooze.set(snoozeMatch);
    } else if (r.snoozeMinutes) {
      this.selectedSnooze.set({ label: `${r.snoozeMinutes} minutes`, minutes: r.snoozeMinutes });
    }
  }

  private formatTimeFromDate(d: Date): string {
    let h = d.getHours();
    const m = d.getMinutes();
    const period = h >= 12 ? 'PM' : 'AM';
    h = h % 12;
    if (h === 0) {
      h = 12;
    }
    return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')} ${period}`;
  }

  @HostListener('document:click')
  closeAllPopovers(): void {
    this.openDropdown.set(null);
    this.isCalendarOpen.set(false);
    this.isClockOpen.set(false);
  }

  // Schedule mode toggle
  setScheduleMode(mode: ScheduleMode): void {
    this.scheduleMode.set(mode);
    this.closeAllPopovers();

    if (mode === 'INTRA_DAY') {
      this.selectedSnooze.set({ label: '5 minutes', minutes: 5 });
    } else {
      this.selectedSnooze.set({ label: '1 day', minutes: 1440 });
    }
  }

  // Dropdown handlers
  toggleDropdown(name: Exclude<DropdownType, null>, event: Event): void {
    event.stopPropagation();
    this.isCalendarOpen.set(false);
    this.isClockOpen.set(false);
    this.openDropdown.set(this.openDropdown() === name ? null : name);
  }

  selectCategory(label: string): void {
    this.selectedCategory.set(label);
    if (label !== 'Other') {
      this.customCategory.set('');
      this.customCategoryTouched.set(false);
    }
    this.openDropdown.set(null);
  }

  onCustomCategoryInput(value: string): void {
    this.customCategory.set(value);
  }

  selectRecurrenceType(type: RecurrenceSelection): void {
    this.recurrenceSelection.set(type);
    this.recurrenceInterval.set(1);
    this.openDropdown.set(null);
  }

  selectSnoozeOption(option: SnoozeOption): void {
    this.selectedSnooze.set(option);
    this.openDropdown.set(null);
  }

  // Calendar handlers
  toggleCalendar(event: Event): void {
    event.stopPropagation();
    this.openDropdown.set(null);
    this.isClockOpen.set(false);

    if (this.isCalendarOpen()) {
      this.isCalendarOpen.set(false);
      return;
    }

    const existing = this.reminderDate();
    if (existing) {
      const [y, m] = existing.split('-').map(Number);
      this.calendarYear.set(y);
      this.calendarMonth.set(m - 1);
    } else {
      const current = new Date();
      this.calendarYear.set(current.getFullYear());
      this.calendarMonth.set(current.getMonth());
    }

    this.isCalendarOpen.set(true);
  }

  prevMonth(): void {
    if (this.calendarMonth() === 0) {
      this.calendarMonth.set(11);
      this.calendarYear.update(y => y - 1);
    } else {
      this.calendarMonth.update(m => m - 1);
    }
  }

  nextMonth(): void {
    if (this.calendarMonth() === 11) {
      this.calendarMonth.set(0);
      this.calendarYear.update(y => y + 1);
    } else {
      this.calendarMonth.update(m => m + 1);
    }
  }

  selectCalendarDay(cell: CalendarDay): void {
    if (cell.isPast) {
      return;
    }
    this.reminderDate.set(cell.dateStr);
    this.isCalendarOpen.set(false);
  }

  selectToday(): void {
    const current = new Date();
    this.reminderDate.set(
      this.formatDateStr(current.getFullYear(), current.getMonth(), current.getDate())
    );
    this.isCalendarOpen.set(false);
  }

  clearCalendarDate(): void {
    this.reminderDate.set('');
    this.isCalendarOpen.set(false);
  }

  formatDisplayDate(dateStr: string): string {
    if (!dateStr) {
      return '';
    }
    const [y, m, d] = dateStr.split('-').map(Number);
    const date = new Date(y, m - 1, d);
    return date.toLocaleDateString('en-US', {
      weekday: 'short',
      month: 'short',
      day: 'numeric',
      year: 'numeric'
    });
  }

  // Clock handlers
  toggleClock(event: Event): void {
    event.stopPropagation();
    this.openDropdown.set(null);
    this.isCalendarOpen.set(false);

    if (this.isClockOpen()) {
      this.isClockOpen.set(false);
      return;
    }

    const existing = this.reminderTime();
    if (existing) {
      const match = existing.match(/^(\d{2}):(\d{2})\s(AM|PM)$/);
      if (match) {
        this.clockHour.set(Number(match[1]));
        this.clockMinute.set(Number(match[2]));
        this.clockPeriod.set(match[3] as 'AM' | 'PM');
      }
    } else {
      this.clockHour.set(9);
      this.clockMinute.set(0);
      this.clockPeriod.set('AM');
    }

    this.clockView.set('hours');
    this.isClockOpen.set(true);
  }

  selectClockHour(hour: number): void {
    this.clockHour.set(hour);
    this.syncClockTime();
    this.clockView.set('minutes');
  }

  selectClockMinute(minute: number): void {
    this.clockMinute.set(minute);
    this.syncClockTime();
  }

  adjustMinute(delta: number): void {
    this.clockMinute.set((this.clockMinute() + delta + 60) % 60);
    this.syncClockTime();
  }

  setClockPeriod(period: 'AM' | 'PM'): void {
    this.clockPeriod.set(period);
    this.syncClockTime();
  }

  confirmClock(): void {
    this.syncClockTime();
    this.isClockOpen.set(false);
  }

  clearClock(): void {
    this.reminderTime.set('');
    this.isClockOpen.set(false);
  }

  private syncClockTime(): void {
    const h = String(this.clockHour()).padStart(2, '0');
    const m = String(this.clockMinute()).padStart(2, '0');
    this.reminderTime.set(`${h}:${m} ${this.clockPeriod()}`);
  }

  formatClockNumber(num: number): string {
    return String(num).padStart(2, '0');
  }

  onFormSubmit(event: Event): void {
    event.preventDefault();
    this.formSubmitted.set(true);
    this.submitSuccess.set(null);
    this.submitError.set(null);

    if (this.isOtherCategory()) {
      this.customCategoryTouched.set(true);
    }

    if (
      this.isTitleInvalid() ||
      this.isCustomCategoryInvalid() ||
      this.isDateMissing() ||
      this.isTimeMissing()
    ) {
      this.submitError.set('Please fill in all required fields before scheduling.');
      return;
    }

    const baseDateStr =
      this.scheduleMode() === 'INTRA_DAY'
        ? this.formatDateStr(new Date().getFullYear(), new Date().getMonth(), new Date().getDate())
        : this.reminderDate();

    const scheduledDate = this.combineDateAndTime(baseDateStr, this.reminderTime());
    if (!scheduledDate || scheduledDate.getTime() <= Date.now()) {
      this.submitError.set('Please select a reminder date and time in the future.');
      return;
    }

    const payload = this.buildPayload(scheduledDate.toISOString());
    const editId = this.editingReminderId();

    this.isSubmitting.set(true);
    const request$ = editId
      ? this.reminderService.updateReminder(editId, payload)
      : this.reminderService.createReminder(payload);

    request$.subscribe({
      next: response => {
        this.isSubmitting.set(false);
        if (editId) {
          this.submitSuccess.set(
            `Reminder "${response.title}" updated and reactivated (ID #${response.id}).`
          );
        } else {
          this.submitSuccess.set(
            `Reminder "${response.title}" scheduled successfully (ID #${response.id}).`
          );
          this.resetForm();
        }
      },
      error: err => {
        this.isSubmitting.set(false);
        let serverMsg =
          'Failed to schedule reminder. Make sure the backend is running on port 8085.';
        if (err?.error?.message) {
          serverMsg = err.error.message;
        } else if (typeof err?.error === 'string') {
          serverMsg = err.error;
        } else if (err?.error && typeof err.error === 'object') {
          const fieldErrors = Object.entries(err.error)
            .map(([field, msg]) => `${field}: ${msg}`)
            .join(' | ');
          if (fieldErrors) {
            serverMsg = fieldErrors;
          }
        }
        this.submitError.set(serverMsg);
      }
    });
  }

  private buildPayload(scheduledAt: string): CreateReminderPayload {
    const rec = this.recurrenceSelection();
    const isRecurring = rec !== 'NONE';

    return {
      title: this.title().trim(),
      description: this.description().trim() || null,
      category: this.selectedCategory(),
      customCategory: this.isOtherCategory() ? this.customCategory().trim() : null,
      scheduledAt,
      timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
      channel: this.notificationChannel(),
      isRecurring,
      recurrenceType: isRecurring ? rec : null,
      recurrenceInterval: isRecurring ? this.recurrenceInterval() : null,
      snoozeMinutes: this.selectedSnooze().minutes
    };
  }

  private combineDateAndTime(dateStr: string, timeStr: string): Date | null {
    if (!dateStr || !timeStr) {
      return null;
    }
    const [year, month, day] = dateStr.split('-').map(Number);
    const match = timeStr.match(/^(\d{2}):(\d{2})\s(AM|PM)$/);
    if (!match) {
      return null;
    }

    let hours = Number(match[1]);
    const minutes = Number(match[2]);
    const period = match[3];

    if (period === 'PM' && hours < 12) {
      hours += 12;
    } else if (period === 'AM' && hours === 12) {
      hours = 0;
    }

    return new Date(year, month - 1, day, hours, minutes, 0, 0);
  }

  dismissPopup(): void {
    const wasEditSuccess = this.isEditMode() && !!this.submitSuccess();
    this.submitSuccess.set(null);
    this.submitError.set(null);
    if (wasEditSuccess) {
      void this.router.navigate(['/notifications']);
    }
  }

  private resetForm(): void {
    this.title.set('');
    this.description.set('');
    this.customCategory.set('');
    this.customCategoryTouched.set(false);
    this.reminderDate.set('');
    this.reminderTime.set('');
    this.formSubmitted.set(false);
  }

  private formatDateStr(year: number, monthIndex: number, day: number): string {
    return `${year}-${String(monthIndex + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
  }
}
