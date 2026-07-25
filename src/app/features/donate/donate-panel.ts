import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { DonateService } from '../../state/donate.service';

/** Sentinel for the "other amount" choice. */
const CUSTOM = -1;

/**
 * Voluntary "support development" panel shown beside the export.
 *
 * Self-contained by design: it owns its own loading and error state and never
 * reports upward, so a failing payment API cannot affect the export button.
 */
@Component({
  selector: 'app-donate-panel',
  imports: [MatButtonModule, MatIconModule, MatProgressSpinnerModule],
  templateUrl: './donate-panel.html',
})
export class DonatePanel implements OnInit {
  protected readonly donate = inject(DonateService);

  protected readonly CUSTOM = CUSTOM;
  protected readonly selected = signal<number>(0);
  protected readonly customCzk = signal<number | null>(null);

  /** The amount that would actually be sent, or null when it isn't valid yet. */
  protected readonly amount = computed<number | null>(() => {
    const cfg = this.donate.config();
    if (!cfg) return null;

    const raw = this.selected() === CUSTOM ? this.customCzk() : this.selected();
    if (raw == null || !Number.isFinite(raw)) return null;

    const czk = Math.round(raw);
    return czk >= cfg.minCzk && czk <= cfg.maxCzk ? czk : null;
  });

  /** Why the custom amount is rejected — shown only once something is typed. */
  protected readonly customHint = computed<string | null>(() => {
    const cfg = this.donate.config();
    const raw = this.customCzk();
    if (!cfg || this.selected() !== CUSTOM || raw == null) return null;
    if (raw < cfg.minCzk) return `Minimum is ${cfg.minCzk} Kč`;
    if (raw > cfg.maxCzk) return `Maximum is ${cfg.maxCzk} Kč`;
    return null;
  });

  protected readonly busy = computed(
    () => this.donate.state() === 'loading' || this.donate.state() === 'redirecting',
  );

  protected readonly buttonLabel = computed(() => {
    if (this.busy()) return 'Redirecting to payment…';
    const czk = this.amount();
    return czk == null ? 'Pick an amount' : `Donate ${czk} Kč`;
  });

  ngOnInit(): void {
    this.donate.loadConfig();
  }

  protected pick(amountCzk: number): void {
    this.selected.set(amountCzk);
    if (this.donate.state() === 'error') this.donate.reset();
  }

  protected setCustom(value: number): void {
    this.customCzk.set(Number.isFinite(value) ? value : null);
  }

  protected submit(): void {
    const amount = this.amount();
    if (amount != null) this.donate.donate(amount);
  }
}
