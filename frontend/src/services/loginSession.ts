export type AuthArrival = 'signed-out' | 'idle-logout' | 'load-profile';

/** Un usuario de Firebase no borra la sesión. Solo el cierre o la inactividad lo hacen. */
export function authArrival(user: unknown, idleExpired: boolean): AuthArrival {
  if (!user) return 'signed-out';
  if (idleExpired) return 'idle-logout';
  return 'load-profile';
}

export function prepareLoginActivity(clear: () => void, touch: () => void): void {
  clear();
  touch();
}

export function shouldCommitProfile(revisionAtStart: number, revisionNow: number): boolean {
  return revisionAtStart === revisionNow;
}

/** Si el perfil falla después de Firebase, se cierra esa sesión y se conserva el error de la API. */
export async function completeLoginProfile(
  loadProfile: () => Promise<void>,
  logout: () => Promise<void>,
): Promise<void> {
  try {
    await loadProfile();
  } catch (error) {
    await logout();
    throw error;
  }
}
