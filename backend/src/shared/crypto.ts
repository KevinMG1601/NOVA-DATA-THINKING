import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';
import { env } from '../config/env.js';
import { AppError } from './errors.js';

/**
 * Cifrado simétrico para credenciales guardadas en la base (AES-256-GCM).
 * La llave viene de APP_ENCRYPTION_KEY (32 bytes en base64 o hex).
 * Formato almacenado: "v1:<iv_b64>:<tag_b64>:<cipher_b64>".
 */

const PREFIX = 'v1';

function key(): Buffer {
  const raw = env.APP_ENCRYPTION_KEY?.trim();
  if (!raw) {
    throw new AppError(
      'Falta APP_ENCRYPTION_KEY para cifrar credenciales. Configúrala en el entorno.',
      500,
      'ENCRYPTION_KEY_MISSING',
    );
  }
  const buf = /^[0-9a-fA-F]{64}$/.test(raw) ? Buffer.from(raw, 'hex') : Buffer.from(raw, 'base64');
  if (buf.length !== 32) {
    throw new AppError('APP_ENCRYPTION_KEY debe ser de 32 bytes (base64 o hex).', 500, 'ENCRYPTION_KEY_INVALID');
  }
  return buf;
}

export function encryptSecret(plain: string): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', key(), iv);
  const enc = Buffer.concat([cipher.update(plain, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return [PREFIX, iv.toString('base64'), tag.toString('base64'), enc.toString('base64')].join(':');
}

export function decryptSecret(stored: string): string {
  const parts = stored.split(':');
  if (parts.length !== 4 || parts[0] !== PREFIX) {
    throw new AppError('Credencial cifrada con formato inválido.', 500, 'ENCRYPTION_FORMAT');
  }
  const [, ivB64, tagB64, dataB64] = parts;
  const decipher = createDecipheriv('aes-256-gcm', key(), Buffer.from(ivB64!, 'base64'));
  decipher.setAuthTag(Buffer.from(tagB64!, 'base64'));
  return Buffer.concat([decipher.update(Buffer.from(dataB64!, 'base64')), decipher.final()]).toString('utf8');
}

/** True si el texto ya está en el formato cifrado de esta app. */
export function isEncrypted(value: string): boolean {
  return typeof value === 'string' && value.startsWith(`${PREFIX}:`);
}

/** Solo para pruebas: indica si hay llave configurada. */
export function hasEncryptionKey(): boolean {
  return Boolean(env.APP_ENCRYPTION_KEY?.trim());
}
