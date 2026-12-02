import { spawn } from 'node:child_process';
import { mkdtemp, rm, stat } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { env } from '../../config/env.js';
import { AppError } from '../../shared/errors.js';
import { requirePermission } from '../../shared/permissions.js';
import type { AuthUser } from '../../shared/types.js';

export interface PgDumpCommand {
  args: string[];
  env: Record<string, string>;
}

export interface BackupFile {
  path: string;
  filename: string;
  sizeBytes: number;
  /** Borra el archivo temporal. Es seguro llamarlo más de una vez. */
  discard: () => Promise<void>;
}

export type PgDumpRunner = (command: PgDumpCommand) => Promise<void>;

export interface BackupOptions {
  databaseUrl?: string;
  now?: Date;
  run?: PgDumpRunner;
}

let running = false;

/** `operacion-AAAA-MM-DD-HHmm.dump`, con la hora de Bogotá. */
export function backupFilename(now = new Date()): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Bogota',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(now);
  const value = (type: string) => parts.find((part) => part.type === type)?.value ?? '00';
  return `operacion-${value('year')}-${value('month')}-${value('day')}-${value('hour')}${value('minute')}.dump`;
}

/** Arma los argumentos de `pg_dump`. La contraseña va por entorno, nunca en los argumentos. */
export function pgDumpCommand(databaseUrl: string, outputFile: string): PgDumpCommand {
  let url: URL;
  try {
    url = new URL(databaseUrl);
  } catch {
    throw new AppError('La conexión a la base de datos no es válida para generar el backup.', 500, 'BACKUP_FAILED');
  }
  const database = decodeURIComponent(url.pathname.replace(/^\//, ''));
  if (!url.hostname || !database) {
    throw new AppError('La conexión a la base de datos no es válida para generar el backup.', 500, 'BACKUP_FAILED');
  }
  const args = [
    '--format=custom',
    '--no-password',
    `--host=${url.hostname}`,
    `--port=${url.port || '5432'}`,
    `--dbname=${database}`,
    `--file=${outputFile}`,
  ];
  if (url.username) args.push(`--username=${decodeURIComponent(url.username)}`);
  const childEnv: Record<string, string> = {};
  if (process.env.PATH) childEnv.PATH = process.env.PATH;
  if (url.password) childEnv.PGPASSWORD = decodeURIComponent(url.password);
  return { args, env: childEnv };
}

const runPgDump: PgDumpRunner = (command) => new Promise((resolve, reject) => {
  const child = spawn('pg_dump', command.args, { env: command.env, stdio: ['ignore', 'ignore', 'pipe'] });
  let stderr = '';
  child.stderr.on('data', (chunk: Buffer) => {
    if (stderr.length < 4000) stderr += chunk.toString();
  });
  child.on('error', (error: NodeJS.ErrnoException) => {
    if (error.code === 'ENOENT') {
      reject(new AppError('Este servidor no tiene pg_dump instalado, no se puede generar el backup.', 503, 'BACKUP_UNAVAILABLE'));
      return;
    }
    reject(new AppError('No se pudo iniciar el backup.', 500, 'BACKUP_FAILED'));
  });
  child.on('close', (code) => {
    if (code === 0) {
      resolve();
      return;
    }
    console.error('pg_dump terminó con error', { code, stderr: stderr.trim() });
    reject(new AppError('No se pudo generar el backup. Revisa los registros del servidor.', 500, 'BACKUP_FAILED'));
  });
});

/** Genera el backup en un archivo temporal. Quien lo llame debe usar `discard()` al terminar. */
export async function createBackup(user: AuthUser, options: BackupOptions = {}): Promise<BackupFile> {
  requirePermission(user, 'download_backup');
  if (running) throw new AppError('Ya hay un backup en curso. Espera a que termine.', 409, 'CONFLICT');
  running = true;
  let directory = '';
  try {
    directory = await mkdtemp(path.join(os.tmpdir(), 'nova-backup-'));
    const filename = backupFilename(options.now);
    const file = path.join(directory, filename);
    await (options.run ?? runPgDump)(pgDumpCommand(options.databaseUrl ?? env.DATABASE_URL, file));
    const info = await stat(file).catch(() => null);
    if (!info || info.size === 0) {
      throw new AppError('El backup salió vacío y se descartó.', 500, 'BACKUP_FAILED');
    }
    const folder = directory;
    return {
      path: file,
      filename,
      sizeBytes: info.size,
      discard: () => rm(folder, { recursive: true, force: true }),
    };
  } catch (error) {
    if (directory) await rm(directory, { recursive: true, force: true });
    throw error;
  } finally {
    running = false;
  }
}
