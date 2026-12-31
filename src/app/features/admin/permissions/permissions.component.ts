import { ChangeDetectionStrategy, Component, OnInit, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';

import { Api } from '../../../api/api';
import { listPermissions, updateRolePermissions } from '../../../api/functions';
import { PermissionMatrix, RolePermissions } from '../../../api/models';
import { ROLE_LABELS } from '../../../core/auth/auth.store';
import { apiErrorMessage } from '../../../core/http/api-error';
import { ToastService } from '../../../core/notify/toast.service';
import { StateComponent } from '../../../shared/ui/state/state.component';
import { groupPermissions } from './permission-groups';

type EditableRole = 'agency_manager' | 'cashier' | 'boarding_agent' | 'driver' | 'parcel_agent' | 'finance';

const same = (a: string[], b: string[]) => a.length === b.length && a.every((x) => b.includes(x));

/** Droits de chaque rôle, réglables par l'administrateur (les exceptions d'une personne se règlent dans Personnel). */
@Component({
  selector: 'bv-permissions',
  imports: [StateComponent, RouterLink],
  templateUrl: './permissions.component.html',
  styleUrl: './permissions.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PermissionsComponent implements OnInit {
  private readonly api = inject(Api);
  private readonly toast = inject(ToastService);

  protected readonly matrix = signal<PermissionMatrix | null>(null);
  /** Droits cochés à l'écran, par rôle ; enregistrés seulement avec le bouton. */
  protected readonly draft = signal<Record<string, string[]>>({});
  protected readonly loading = signal(true);
  protected readonly saving = signal(false);
  protected readonly error = signal<string | null>(null);

  protected readonly roles = computed(() => this.matrix()?.roles ?? []);
  protected readonly groups = computed(() => groupPermissions(this.matrix()?.permissions ?? []));
  protected readonly changed = computed(() =>
    this.roles().filter((r) => r.editable && !same(this.granted(r), r.permissions)),
  );

  async ngOnInit(): Promise<void> {
    await this.load();
  }

  protected async load(): Promise<void> {
    this.loading.set(true);
    this.error.set(null);
    try {
      this.matrix.set(await this.api.invoke(listPermissions));
      this.draft.set({});
    } catch (err) {
      this.error.set(apiErrorMessage(err));
    } finally {
      this.loading.set(false);
    }
  }

  protected roleLabel(role: string): string {
    return (ROLE_LABELS as Record<string, string>)[role] ?? role;
  }

  protected granted(r: RolePermissions): string[] {
    return this.draft()[r.role] ?? r.permissions;
  }

  protected isDefault(r: RolePermissions): boolean {
    return same(this.granted(r), r.defaults);
  }

  protected toggle(r: RolePermissions, code: string, on: boolean): void {
    const others = this.granted(r).filter((c) => c !== code);
    this.draft.update((d) => ({ ...d, [r.role]: on ? [...others, code] : others }));
  }

  protected restore(r: RolePermissions): void {
    this.draft.update((d) => ({ ...d, [r.role]: r.defaults }));
  }

  protected async save(): Promise<void> {
    this.saving.set(true);
    try {
      for (const r of this.changed()) {
        const matrix = await this.api.invoke(updateRolePermissions, {
          role: r.role as EditableRole,
          body: { permissions: this.granted(r) },
        });
        // Rôle enregistré : il quitte la liste des modifications, même si le suivant échoue.
        this.draft.update((d) => Object.fromEntries(Object.entries(d).filter(([role]) => role !== r.role)));
        this.matrix.set(matrix);
      }
      this.toast.success('Droits enregistrés : ils s’appliquent immédiatement.');
    } catch (err) {
      this.toast.error(apiErrorMessage(err));
    } finally {
      this.saving.set(false);
    }
  }
}
