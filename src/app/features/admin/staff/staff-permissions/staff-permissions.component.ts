import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { ChangeDetectionStrategy, Component, OnInit, computed, inject, signal } from '@angular/core';

import { Api } from '../../../../api/api';
import { getStaffPermissions, listPermissions, updateStaffPermissions } from '../../../../api/functions';
import { PermissionInfo, Staff, StaffPermissions } from '../../../../api/models';
import { ROLE_LABELS } from '../../../../core/auth/auth.store';
import { apiErrorMessage } from '../../../../core/http/api-error';
import { StateComponent } from '../../../../shared/ui/state/state.component';
import { groupPermissions } from '../../permissions/permission-groups';

type Choice = 'role' | 'granted' | 'revoked';

/** Exceptions d'une personne : chaque droit suit son rôle, ou est toujours accordé, ou toujours refusé. */
@Component({
  selector: 'bv-staff-permissions',
  imports: [StateComponent],
  templateUrl: './staff-permissions.component.html',
  styleUrl: './staff-permissions.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class StaffPermissionsComponent implements OnInit {
  private readonly api = inject(Api);
  protected readonly ref = inject<DialogRef<boolean>>(DialogRef);
  protected readonly staff = inject<Staff>(DIALOG_DATA);

  protected readonly roleLabel = (ROLE_LABELS as Record<string, string>)[this.staff.role] ?? this.staff.role;
  protected readonly loading = signal(true);
  protected readonly saving = signal(false);
  protected readonly loadError = signal<string | null>(null);
  protected readonly error = signal<string | null>(null);
  protected readonly current = signal<StaffPermissions | null>(null);
  protected readonly choices = signal<Record<string, Choice>>({});
  private readonly permissions = signal<PermissionInfo[]>([]);
  protected readonly groups = computed(() => groupPermissions(this.permissions()));
  protected readonly exceptions = computed(() => Object.values(this.choices()).filter((c) => c !== 'role').length);

  async ngOnInit(): Promise<void> {
    await this.load();
  }

  protected async load(): Promise<void> {
    this.loading.set(true);
    this.loadError.set(null);
    try {
      const [matrix, mine] = await Promise.all([
        this.api.invoke(listPermissions),
        this.api.invoke(getStaffPermissions, { id: this.staff.id }),
      ]);
      this.permissions.set(matrix.permissions);
      this.current.set(mine);
      this.choices.set(
        Object.fromEntries([
          ...mine.granted.map((c) => [c, 'granted' as const]),
          ...mine.revoked.map((c) => [c, 'revoked' as const]),
        ]),
      );
    } catch (err) {
      this.loadError.set(apiErrorMessage(err));
    } finally {
      this.loading.set(false);
    }
  }

  protected choice(code: string): Choice {
    return this.choices()[code] ?? 'role';
  }

  protected inherited(code: string): boolean {
    return this.current()?.inherited.includes(code) ?? false;
  }

  protected forbidden(code: string): boolean {
    return this.current()?.forbidden.includes(code) ?? false;
  }

  protected set(code: string, value: string): void {
    this.choices.update((c) => ({ ...c, [code]: value as Choice }));
  }

  protected async save(): Promise<void> {
    const pick = (wanted: Choice) =>
      Object.entries(this.choices())
        .filter(([, c]) => c === wanted)
        .map(([code]) => code);
    this.saving.set(true);
    this.error.set(null);
    try {
      await this.api.invoke(updateStaffPermissions, {
        id: this.staff.id,
        body: { granted: pick('granted'), revoked: pick('revoked') },
      });
      this.ref.close(true);
    } catch (err) {
      this.error.set(apiErrorMessage(err));
    } finally {
      this.saving.set(false);
    }
  }
}
