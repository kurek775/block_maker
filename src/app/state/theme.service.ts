import { Injectable, computed, effect, signal } from '@angular/core';

export type ThemePref = 'light' | 'dark' | 'system';

const STORAGE_KEY = 'bm.theme';

/** Null where `matchMedia` is unavailable (tests / SSR). */
function darkQuery(): MediaQueryList | null {
  return typeof window !== 'undefined' && typeof window.matchMedia === 'function'
    ? window.matchMedia('(prefers-color-scheme: dark)')
    : null;
}

/**
 * Single source of truth for light/dark. Toggling adds/removes `.dark` on
 * <html>, which flips BOTH Material (via `color-scheme`) and Tailwind (via the
 * `dark:` variant) together. Choice is persisted; defaults to system preference.
 */
@Injectable({ providedIn: 'root' })
export class ThemeService {
  readonly pref = signal<ThemePref>(this.read());

  /** The live OS preference, kept current by the media-query listener. */
  private readonly systemDark = signal(darkQuery()?.matches ?? false);

  readonly isDark = computed(() =>
    this.pref() === 'system' ? this.systemDark() : this.pref() === 'dark',
  );

  constructor() {
    effect(() => document.documentElement.classList.toggle('dark', this.isDark()));

    // Follow OS changes while in `system` mode.
    darkQuery()?.addEventListener('change', (e) => this.systemDark.set(e.matches));
  }

  set(pref: ThemePref): void {
    this.pref.set(pref);
    localStorage.setItem(STORAGE_KEY, pref);
  }

  toggle(): void {
    this.set(this.isDark() ? 'light' : 'dark');
  }

  private read(): ThemePref {
    const v = localStorage.getItem(STORAGE_KEY);
    return v === 'light' || v === 'dark' || v === 'system' ? v : 'system';
  }
}
