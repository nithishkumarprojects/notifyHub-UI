import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { AuthService } from '../../../core/services/auth.service';

type AuthMode = 'LOGIN' | 'REGISTER' | 'FORGOT_REQUEST' | 'FORGOT_RESET';

@Component({
  selector: 'app-login',
  standalone: true,
  templateUrl: './login.component.html',
  styleUrl: './login.component.css'
})
export class LoginComponent implements OnInit {
  private readonly authService = inject(AuthService);
  private readonly router = inject(Router);

  readonly mode = signal<AuthMode>('LOGIN');
  readonly name = signal<string>('');
  readonly email = signal<string>('');
  readonly password = signal<string>('');
  readonly otp = signal<string>('');
  readonly newPassword = signal<string>('');
  readonly showPassword = signal<boolean>(false);

  readonly submitted = signal<boolean>(false);
  readonly isSubmitting = signal<boolean>(false);
  readonly errorMessage = signal<string | null>(null);
  readonly successMessage = signal<string | null>(null);

  readonly isNameInvalid = computed(
    () => this.submitted() && this.mode() === 'REGISTER' && !this.name().trim()
  );

  readonly isEmailInvalid = computed(() => {
    if (!this.submitted()) {
      return false;
    }
    const val = this.email().trim();
    return !val || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(val);
  });

  readonly isPasswordInvalid = computed(
    () =>
      this.submitted() &&
      (this.mode() === 'LOGIN' || this.mode() === 'REGISTER') &&
      this.password().length < 6
  );

  readonly isOtpInvalid = computed(
    () => this.submitted() && this.mode() === 'FORGOT_RESET' && !this.otp().trim()
  );

  readonly isNewPasswordInvalid = computed(
    () =>
      this.submitted() &&
      this.mode() === 'FORGOT_RESET' &&
      this.newPassword().length < 6
  );

  ngOnInit(): void {
    if (this.authService.isAuthenticated()) {
      void this.router.navigate(['/']);
    }
  }

  switchMode(next: AuthMode): void {
    this.mode.set(next);
    this.submitted.set(false);
    this.errorMessage.set(null);
    this.successMessage.set(null);
  }

  onSubmit(event: Event): void {
    event.preventDefault();
    this.submitted.set(true);
    this.errorMessage.set(null);
    this.successMessage.set(null);

    const currentMode = this.mode();

    if (currentMode === 'FORGOT_REQUEST') {
      if (this.isEmailInvalid()) {
        return;
      }
      this.isSubmitting.set(true);
      this.authService.forgotPassword(this.email().trim()).subscribe({
        next: res => {
          this.isSubmitting.set(false);
          this.submitted.set(false);
          this.mode.set('FORGOT_RESET');
          this.successMessage.set(
            res?.message || 'Reset code sent to your email. Enter it below.'
          );
        },
        error: err => {
          this.isSubmitting.set(false);
          this.errorMessage.set(this.extractError(err, 'Could not send reset code.'));
        }
      });
      return;
    }

    if (currentMode === 'FORGOT_RESET') {
      if (this.isEmailInvalid() || this.isOtpInvalid() || this.isNewPasswordInvalid()) {
        return;
      }
      this.isSubmitting.set(true);
      this.authService
        .resetPassword({
          email: this.email().trim(),
          otp: this.otp().trim(),
          newPassword: this.newPassword()
        })
        .subscribe({
          next: res => {
            this.isSubmitting.set(false);
            this.submitted.set(false);
            this.otp.set('');
            this.newPassword.set('');
            this.password.set('');
            this.mode.set('LOGIN');
            this.successMessage.set(
              res?.message || 'Password updated! Please sign in with your new password.'
            );
          },
          error: err => {
            this.isSubmitting.set(false);
            this.errorMessage.set(this.extractError(err, 'Invalid or expired reset code.'));
          }
        });
      return;
    }

    if (this.isNameInvalid() || this.isEmailInvalid() || this.isPasswordInvalid()) {
      return;
    }

    this.isSubmitting.set(true);

    const request$ =
      currentMode === 'LOGIN'
        ? this.authService.login({
            email: this.email().trim(),
            password: this.password()
          })
        : this.authService.register({
            name: this.name().trim(),
            email: this.email().trim(),
            password: this.password(),
            timezone: Intl.DateTimeFormat().resolvedOptions().timeZone
          });

    request$.subscribe({
      next: () => {
        this.isSubmitting.set(false);
        void this.router.navigate(['/']);
      },
      error: err => {
        this.isSubmitting.set(false);
        const fallback =
          currentMode === 'LOGIN'
            ? 'Invalid email or password.'
            : 'Could not create account. Please try again.';
        this.errorMessage.set(this.extractError(err, fallback));
      }
    });
  }

  private extractError(err: any, fallback: string): string {
    if (err?.error?.message) {
      return err.error.message;
    }
    if (typeof err?.error === 'string') {
      return err.error;
    }
    if (err?.error && typeof err.error === 'object') {
      const fieldErrors = Object.entries(err.error)
        .map(([field, m]) => `${field}: ${m}`)
        .join(' | ');
      if (fieldErrors) {
        return fieldErrors;
      }
    }
    return fallback;
  }
}
