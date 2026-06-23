import { Injectable, effect, signal } from '@angular/core';

export type ThemePref = 'light' | 'dark' | 'system';

const STORAGE_KEY = 'bm.theme';

/**
 * Single source of truth for light/dark. Toggling adds/removes `.dark` on
 * <html>, which flips BOTH Material (via `color-scheme`) and Tailwind (via the
 * `dark:` variant) together. Choice is persisted; defaults to system preference.
 */
@Injectable({ providedIn: 'root' })
export class ThemeService {
  readonly pref = signal<ThemePref>(this.read());

  constructor() {
    effect(() => this.apply(this.pref()));

    // Follow OS changes while in `system` mode.
    this.darkQuery()?.addEventListener('change', () => {
      if (this.pref() === 'system') this.apply('system');
    });
  }

  set(pref: ThemePref): void {
    this.pref.set(pref);
    localStorage.setItem(STORAGE_KEY, pref);
  }

  toggle(): void {
    this.set(this.isDark() ? 'light' : 'dark');
  }

  isDark(): boolean {
    const p = this.pref();
    return p === 'system' ? this.systemPrefersDark() : p === 'dark';
  }

  private apply(pref: ThemePref): void {
    const dark = pref === 'system' ? this.systemPrefersDark() : pref === 'dark';
    document.documentElement.classList.toggle('dark', dark);
  }

  private systemPrefersDark(): boolean {
    return this.darkQuery()?.matches ?? false;
  }

  /** Null where `matchMedia` is unavailable (tests / SSR). */
  private darkQuery(): MediaQueryList | null {
    return typeof window !== 'undefined' && typeof window.matchMedia === 'function'
      ? window.matchMedia('(prefers-color-scheme: dark)')
      : null;
  }

  private read(): ThemePref {
    const v = localStorage.getItem(STORAGE_KEY);
    return v === 'light' || v === 'dark' || v === 'system' ? v : 'system';
  }
}
