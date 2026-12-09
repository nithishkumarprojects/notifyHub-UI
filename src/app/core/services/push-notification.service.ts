import { HttpClient } from '@angular/common/http';
import { Injectable, effect, inject, signal } from '@angular/core';
import { getApps, initializeApp } from 'firebase/app';
import { getMessaging, getToken, isSupported, onMessage } from 'firebase/messaging';
import { firstValueFrom } from 'rxjs';
import { firebaseConfig, firebaseVapidKey } from '../config/firebase.config';
import { AuthService } from './auth.service';

export interface RegisterDevicePayload {
  fcmToken: string;
  platform: 'WEB_PWA' | 'ANDROID';
  deviceName: string;
}

export interface DeviceTokenItem {
  id: number;
  fcmToken?: string;
  platform: 'WEB_PWA' | 'ANDROID';
  deviceName: string;
  active: boolean;
  lastSeenAt: string;
}

@Injectable({
  providedIn: 'root'
})
export class PushNotificationService {
  private readonly http = inject(HttpClient);
  private readonly authService = inject(AuthService);
  private readonly devicesBaseUrl = 'http://localhost:8085/api/v1/devices';

  private foregroundListenerAttached = false;
  private lastSyncedUserId: number | null = null;

  readonly isRegistering = signal<boolean>(false);
  readonly pushEnabled = signal<boolean>(false);
  readonly pushStatusMessage = signal<string | null>(null);
  readonly pushError = signal<string | null>(null);
  readonly foregroundNotification = signal<{ title: string; body: string } | null>(null);

  constructor() {
    effect(() => {
      const user = this.authService.currentUser();
      if (!user) {
        this.pushEnabled.set(false);
        this.pushStatusMessage.set(null);
        this.pushError.set(null);
        this.lastSyncedUserId = null;
        return;
      }

      if (this.lastSyncedUserId !== user.id) {
        this.lastSyncedUserId = user.id;
        void this.syncExistingPermissionWithBackend();
      }
    });
  }

  private async syncExistingPermissionWithBackend(): Promise<void> {
    if (typeof window === 'undefined' || !('Notification' in window)) {
      return;
    }
    if (Notification.permission !== 'granted') {
      this.pushEnabled.set(false);
      return;
    }

    const supported = await isSupported();
    if (!supported || !('serviceWorker' in navigator)) {
      return;
    }

    try {
      const app = getApps().length > 0 ? getApps()[0] : initializeApp(firebaseConfig);
      const messaging = getMessaging(app);
      const registration = await navigator.serviceWorker.register('/firebase-messaging-sw.js');
      const activeRegistration = await this.waitForActiveServiceWorker(registration);

      const fcmToken = await getToken(messaging, {
        vapidKey: firebaseVapidKey,
        serviceWorkerRegistration: activeRegistration
      });

      if (!fcmToken) {
        this.pushEnabled.set(false);
        return;
      }

      const devices = await firstValueFrom(
        this.http.get<DeviceTokenItem[]>(this.devicesBaseUrl)
      );

      const isRegistered = devices.some(
        device => device.active && device.fcmToken === fcmToken
      );

      if (isRegistered) {
        this.attachForegroundListener(messaging);
        this.pushEnabled.set(true);
      } else {
        this.pushEnabled.set(false);
      }
    } catch {
      this.pushEnabled.set(false);
    }
  }

  async enablePushNotifications(): Promise<void> {
    this.pushError.set(null);
    this.pushStatusMessage.set(null);

    const supported = await isSupported();
    if (!supported || !('serviceWorker' in navigator) || !('Notification' in window)) {
      this.pushError.set('Push notifications are not supported in this browser.');
      return;
    }

    this.isRegistering.set(true);
    try {
      const permission = await Notification.requestPermission();
      if (permission !== 'granted') {
        this.pushEnabled.set(false);
        this.pushError.set(
          'Notification permission was denied. Please allow notifications in browser settings.'
        );
        this.isRegistering.set(false);
        return;
      }

      const app = getApps().length > 0 ? getApps()[0] : initializeApp(firebaseConfig);
      const messaging = getMessaging(app);

      const registration = await navigator.serviceWorker.register('/firebase-messaging-sw.js');
      const activeRegistration = await this.waitForActiveServiceWorker(registration);
      const fcmToken = await getToken(messaging, {
        vapidKey: firebaseVapidKey,
        serviceWorkerRegistration: activeRegistration
      });

      if (!fcmToken) {
        this.pushEnabled.set(false);
        this.pushError.set('Could not obtain an FCM token from Firebase.');
        this.isRegistering.set(false);
        return;
      }

      const payload: RegisterDevicePayload = {
        fcmToken,
        platform: 'WEB_PWA',
        deviceName: navigator.userAgent.slice(0, 120)
      };

      await firstValueFrom(this.http.post(`${this.devicesBaseUrl}/register`, payload));

      this.attachForegroundListener(messaging);

      this.pushEnabled.set(true);
      this.pushStatusMessage.set('Push notifications enabled for this device.');
    } catch (err: unknown) {
      this.pushEnabled.set(false);
      const message =
        err instanceof Error
          ? err.message
          : 'Failed to register device for push notifications.';
      this.pushError.set(message);
    } finally {
      this.isRegistering.set(false);
    }
  }

  dismissForegroundNotification(): void {
    this.foregroundNotification.set(null);
  }

  private attachForegroundListener(messaging: ReturnType<typeof getMessaging>): void {
    if (this.foregroundListenerAttached) {
      return;
    }
    this.foregroundListenerAttached = true;

    onMessage(messaging, message => {
      const title =
        message.notification?.title || message.data?.['title'] || 'NotifyHub Reminder';
      const body =
        message.notification?.body || message.data?.['body'] || 'You have a due reminder.';
      this.foregroundNotification.set({ title, body });
    });
  }

  private async waitForActiveServiceWorker(
    registration: ServiceWorkerRegistration
  ): Promise<ServiceWorkerRegistration> {
    if (registration.active) {
      return registration;
    }

    const worker = registration.installing ?? registration.waiting;
    if (worker) {
      await new Promise<void>((resolve, reject) => {
        const onStateChange = () => {
          if (worker.state === 'activated') {
            worker.removeEventListener('statechange', onStateChange);
            resolve();
          } else if (worker.state === 'redundant') {
            worker.removeEventListener('statechange', onStateChange);
            reject(
              new Error(
                'Service worker failed to activate. Check DevTools → Application → Service Workers.'
              )
            );
          }
        };
        worker.addEventListener('statechange', onStateChange);
      });
    }

    return navigator.serviceWorker.ready;
  }
}
