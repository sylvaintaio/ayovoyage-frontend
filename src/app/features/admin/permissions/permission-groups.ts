import { PermissionInfo } from '../../../api/models';

export interface PermissionGroup {
  name: string;
  permissions: PermissionInfo[];
}

/** Droits regroupés par domaine, dans l'ordre du catalogue de l'API. */
export function groupPermissions(list: PermissionInfo[]): PermissionGroup[] {
  const groups: PermissionGroup[] = [];
  for (const p of list) {
    const group = groups.find((g) => g.name === p.group);
    if (group) {
      group.permissions.push(p);
    } else {
      groups.push({ name: p.group, permissions: [p] });
    }
  }
  return groups;
}
