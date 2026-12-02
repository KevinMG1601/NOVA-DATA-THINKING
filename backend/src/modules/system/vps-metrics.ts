import { statfs } from 'node:fs/promises';
import os from 'node:os';
import type { AuthUser } from '../../shared/types.js';
import { requirePermission } from '../../shared/permissions.js';

export interface VpsSample {
  hostname: string;
  platform: string;
  arch: string;
  cpuCount: number;
  loadAvg: readonly [number, number, number];
  uptimeSeconds: number;
  totalMemoryBytes: number;
  freeMemoryBytes: number;
  processRssBytes: number;
  diskTotalBytes: number | null;
  diskFreeBytes: number | null;
  collectedAt: string;
}

export interface VpsByteUsage {
  total_bytes: number;
  used_bytes: number;
  free_bytes: number;
  used_percent: number;
  total_label: string;
  used_label: string;
  free_label: string;
}

export interface VpsMetrics {
  hostname: string;
  platform: string;
  arch: string;
  cpu_count: number;
  load: { one: number; five: number; fifteen: number };
  uptime_seconds: number;
  uptime_label: string;
  memory: VpsByteUsage;
  process_rss_bytes: number;
  process_rss_label: string;
  disk: VpsByteUsage | null;
  collected_at: string;
}

export function usedPercent(used: number, total: number): number {
  if (!Number.isFinite(used) || !Number.isFinite(total) || total <= 0) return 0;
  const ratio = Math.min(1, Math.max(0, used / total));
  return Math.round(ratio * 1000) / 10;
}

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB', 'TB'];
  let value = bytes;
  let index = 0;
  while (value >= 1024 && index < units.length - 1) {
    value /= 1024;
    index += 1;
  }
  const digits = index === 0 || value >= 10 ? 0 : 1;
  const rounded = value.toFixed(digits).replace(/\.0$/, '');
  return `${rounded} ${units[index]}`;
}

export function formatUptime(seconds: number): string {
  const total = Number.isFinite(seconds) ? Math.max(0, Math.floor(seconds)) : 0;
  const days = Math.floor(total / 86_400);
  const hours = Math.floor((total % 86_400) / 3_600);
  const minutes = Math.floor((total % 3_600) / 60);
  const parts: string[] = [];
  if (days) parts.push(`${days} d`);
  if (hours || days) parts.push(`${hours} h`);
  parts.push(`${minutes} min`);
  return parts.join(' ');
}

function byteUsage(total: number, free: number): VpsByteUsage {
  const used = Math.max(0, total - free);
  return {
    total_bytes: total,
    used_bytes: used,
    free_bytes: Math.max(0, free),
    used_percent: usedPercent(used, total),
    total_label: formatBytes(total),
    used_label: formatBytes(used),
    free_label: formatBytes(free),
  };
}

export function buildVpsMetrics(sample: VpsSample): VpsMetrics {
  const disk = sample.diskTotalBytes == null || sample.diskFreeBytes == null
    ? null
    : byteUsage(sample.diskTotalBytes, sample.diskFreeBytes);
  return {
    hostname: sample.hostname,
    platform: sample.platform,
    arch: sample.arch,
    cpu_count: sample.cpuCount,
    load: {
      one: roundLoad(sample.loadAvg[0]),
      five: roundLoad(sample.loadAvg[1]),
      fifteen: roundLoad(sample.loadAvg[2]),
    },
    uptime_seconds: Math.max(0, Math.floor(sample.uptimeSeconds)),
    uptime_label: formatUptime(sample.uptimeSeconds),
    memory: byteUsage(sample.totalMemoryBytes, sample.freeMemoryBytes),
    process_rss_bytes: Math.max(0, sample.processRssBytes),
    process_rss_label: formatBytes(sample.processRssBytes),
    disk,
    collected_at: sample.collectedAt,
  };
}

function roundLoad(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.round(value * 100) / 100;
}

export async function readVpsSample(root = '/'): Promise<VpsSample> {
  const load = os.loadavg();
  let diskTotalBytes: number | null = null;
  let diskFreeBytes: number | null = null;
  try {
    const disk = await statfs(root);
    diskTotalBytes = disk.blocks * disk.bsize;
    diskFreeBytes = disk.bavail * disk.bsize;
  } catch {
    diskTotalBytes = null;
    diskFreeBytes = null;
  }
  return {
    hostname: os.hostname(),
    platform: os.platform(),
    arch: os.arch(),
    cpuCount: os.cpus().length,
    loadAvg: [load[0] ?? 0, load[1] ?? 0, load[2] ?? 0],
    uptimeSeconds: os.uptime(),
    totalMemoryBytes: os.totalmem(),
    freeMemoryBytes: os.freemem(),
    processRssBytes: process.memoryUsage().rss,
    diskTotalBytes,
    diskFreeBytes,
    collectedAt: new Date().toISOString(),
  };
}

export async function vpsMetrics(user: AuthUser): Promise<VpsMetrics> {
  requirePermission(user, 'view_vps_metrics');
  return buildVpsMetrics(await readVpsSample());
}
