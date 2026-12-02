export interface NavGroupDef {
  id: string;
  label: string;
  paths: string[];
}

export const NAV_GROUPS: NavGroupDef[] = [
  { id: 'caja', label: 'Cuadres', paths: ['/app/cuadres', '/app/gastos'] },
  { id: 'bajas', label: 'Bajas', paths: ['/app/bajas', '/app/productos'] },
  { id: 'config', label: 'Configuración', paths: ['/app/admin', '/app/sistema', '/app/sistema/epico'] },
];

export type NavEntry<T> =
  | { kind: 'link'; link: T }
  | { kind: 'group'; id: string; label: string; links: T[] };

export function arrangeNav<T extends { to: string }>(links: T[], groups: NavGroupDef[] = NAV_GROUPS): Array<NavEntry<T>> {
  const consumed = new Set<string>();
  const result: Array<NavEntry<T>> = [];
  for (const link of links) {
    if (consumed.has(link.to)) continue;
    const group = groups.find((item) => item.paths.includes(link.to));
    if (!group) {
      result.push({ kind: 'link', link });
      continue;
    }
    const members = group.paths
      .map((path) => links.find((item) => item.to === path))
      .filter((item): item is T => Boolean(item));
    members.forEach((item) => consumed.add(item.to));
    if (members.length < 2) {
      members.forEach((item) => result.push({ kind: 'link', link: item }));
      continue;
    }
    result.push({ kind: 'group', id: group.id, label: group.label, links: members });
  }
  return result;
}

export function navGroupMatches(pathname: string, paths: string[]): boolean {
  return paths.some((path) => pathname === path || pathname.startsWith(`${path}/`));
}
