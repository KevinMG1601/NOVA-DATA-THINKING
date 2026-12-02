import { readdir, stat, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it, vi } from 'vitest';

vi.mock('../src/config/env.js', () => ({
  env: { DATABASE_URL: 'postgresql://operacion:secreta@db:5432/operacion' },
}));

const { backupFilename, createBackup, pgDumpCommand } = await import('../src/modules/system/backup.js');
const { hasPermission } = await import('../src/shared/permissions.js');
const { AppError } = await import('../src/shared/errors.js');

type Role = Parameters<typeof hasPermission>[0]['role'];

function user(role: Role) {
  return { id: role, name: role, email: '', role, branches: ['norte'], active: true };
}

async function backupDirs(): Promise<string[]> {
  return (await readdir(os.tmpdir())).filter((name) => name.startsWith('nova-backup-'));
}

describe('permiso download_backup', () => {
  it('solo el superadmin puede descargar el backup', () => {
    expect(hasPermission(user('superadmin'), 'download_backup')).toBe(true);
    for (const role of ['gerencia', 'tesoreria', 'administrador', 'ingeniera', 'cajero', 'jefe'] as const) {
      expect(hasPermission(user(role), 'download_backup')).toBe(false);
    }
  });

  it('un rol sin permiso recibe 403 y no se ejecuta pg_dump', async () => {
    const run = vi.fn(async () => undefined);
    await expect(createBackup(user('gerencia'), { run })).rejects.toMatchObject({ status: 403 });
    expect(run).not.toHaveBeenCalled();
  });
});

describe('nombre del archivo', () => {
  it('lleva la fecha y hora de Bogotá', () => {
    expect(backupFilename(new Date('2026-12-01T17:05:00.000Z'))).toBe('operacion-2026-12-01-1205.dump');
  });

  it('pasada la medianoche de Bogotá sigue el día local, no el UTC', () => {
    expect(backupFilename(new Date('2026-12-02T03:30:00.000Z'))).toBe('operacion-2026-12-01-2230.dump');
  });
});

describe('comando de pg_dump', () => {
  it('la contraseña va por entorno y no aparece en los argumentos', () => {
    const command = pgDumpCommand('postgresql://operacion:p%40ss@db:5432/operacion?schema=public', '/tmp/x.dump');
    expect(command.env.PGPASSWORD).toBe('p@ss');
    expect(command.args.join(' ')).not.toContain('p@ss');
    expect(command.args.join(' ')).not.toContain('p%40ss');
    expect(command.args).toEqual(expect.arrayContaining([
      '--format=custom',
      '--host=db',
      '--port=5432',
      '--dbname=operacion',
      '--username=operacion',
      '--file=/tmp/x.dump',
    ]));
  });

  it('rechaza una URL de conexión inválida', () => {
    expect(() => pgDumpCommand('no-es-una-url', '/tmp/x.dump')).toThrow(AppError);
  });
});

describe('generación del backup', () => {
  const databaseUrl = 'postgresql://operacion:secreta@db:5432/operacion';
  const now = new Date('2026-12-01T17:05:00.000Z');

  it('devuelve el archivo con nombre, tamaño y lo borra al descartar', async () => {
    const before = (await backupDirs()).length;
    const backup = await createBackup(user('superadmin'), {
      databaseUrl,
      now,
      run: async (command) => {
        const file = command.args.find((arg) => arg.startsWith('--file='))?.slice('--file='.length) ?? '';
        await writeFile(file, 'PGDMP-contenido');
      },
    });
    expect(backup.filename).toBe('operacion-2026-12-01-1205.dump');
    expect(backup.sizeBytes).toBeGreaterThan(0);
    expect((await stat(backup.path)).isFile()).toBe(true);

    await backup.discard();
    await backup.discard();
    await expect(stat(backup.path)).rejects.toThrow();
    expect((await backupDirs()).length).toBe(before);
  });

  it('si pg_dump falla no deja archivos temporales y libera el candado', async () => {
    const before = (await backupDirs()).length;
    await expect(createBackup(user('superadmin'), {
      databaseUrl,
      run: async () => { throw new AppError('No se pudo generar el backup.', 500, 'BACKUP_FAILED'); },
    })).rejects.toMatchObject({ status: 500 });
    expect((await backupDirs()).length).toBe(before);

    const retry = await createBackup(user('superadmin'), {
      databaseUrl,
      run: async (command) => {
        await writeFile(command.args.find((arg) => arg.startsWith('--file='))?.slice(7) ?? '', 'x');
      },
    });
    await retry.discard();
  });

  it('un archivo vacío se descarta con error', async () => {
    const before = (await backupDirs()).length;
    await expect(createBackup(user('superadmin'), {
      databaseUrl,
      run: async (command) => {
        await writeFile(command.args.find((arg) => arg.startsWith('--file='))?.slice(7) ?? '', '');
      },
    })).rejects.toMatchObject({ status: 500 });
    expect((await backupDirs()).length).toBe(before);
  });

  it('un segundo backup mientras corre otro responde 409', async () => {
    let release: () => void = () => undefined;
    const gate = new Promise<void>((resolve) => { release = resolve; });
    const first = createBackup(user('superadmin'), {
      databaseUrl,
      run: async (command) => {
        await gate;
        await writeFile(command.args.find((arg) => arg.startsWith('--file='))?.slice(7) ?? '', 'x');
      },
    });
    await expect(createBackup(user('superadmin'), { databaseUrl, run: async () => undefined }))
      .rejects.toMatchObject({ status: 409 });
    release();
    await (await first).discard();
  });

  it('la ruta del archivo queda dentro de un directorio temporal propio', async () => {
    const backup = await createBackup(user('superadmin'), {
      databaseUrl,
      run: async (command) => {
        await writeFile(command.args.find((arg) => arg.startsWith('--file='))?.slice(7) ?? '', 'x');
      },
    });
    expect(path.basename(path.dirname(backup.path))).toMatch(/^nova-backup-/);
    await backup.discard();
  });
});
