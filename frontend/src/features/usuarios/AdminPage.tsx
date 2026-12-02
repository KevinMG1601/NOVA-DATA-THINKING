import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import type { Employee, EmployeeImportResult, Role, UserProfile } from '@/types';
import { queryKeys } from '@/app/queryClient';
import { catalogService, userService } from '@/services/userService';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/context/ToastContext';
import { nameOf } from '@/utils/names';
import { ROLE_LABELS, isInventedUserId } from '@/utils/roles';
import { RoleGuard } from '@/components/RoleGuard';
import { ADMIN_ROLES } from '@/utils/routeAccess';
import { useMediaQuery } from '@/hooks/useMediaQuery';
import { Modal } from '@/components/Modal';
import { MultiSelect } from '@/components/MultiSelect';
import { EmptyState } from '@/components/EmptyState';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { CashPhotoLimitsSection } from '@/features/usuarios/CashPhotoLimitsSection';

const EMPLOYEE_TEMPLATE = 'nombre,cc,contrato_siigo,sede\nAna Martínez,1030123456,CT-1001,Principal\n';

function generatePassword(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789';
  return Array.from({ length: 10 }, () => chars[Math.floor(Math.random() * chars.length)] ?? 'A').join('');
}

export function AdminPage() {
  return (
    <RoleGuard roles={ADMIN_ROLES}>
      <AdminPanel />
    </RoleGuard>
  );
}

function AdminPanel() {
  const { branches, profile } = useAuth();
  const { push } = useToast();
  const queryClient = useQueryClient();
  const { data: employees = [] } = useQuery({ queryKey: queryKeys.employees, queryFn: catalogService.employees });
  const { data: users = [] } = useQuery({ queryKey: queryKeys.users, queryFn: userService.list });
  const desktop = useMediaQuery('(min-width: 861px)');
  const [section, setSection] = useState<'usuarios' | 'responsables' | 'sedes' | 'evidencias'>('usuarios');
  const [branchFilter, setBranchFilter] = useState('');
  const [search, setSearch] = useState('');
  const [userSearch, setUserSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState('');
  const [pickedUserId, setPickedUserId] = useState<string | null>(null);
  const [pickedEmployeeId, setPickedEmployeeId] = useState<string | null>(null);
  const [createKind, setCreateKind] = useState<'branches' | 'employees' | 'users' | 'import' | null>(null);
  const [editingUser, setEditingUser] = useState<UserProfile | null>(null);
  const [editingEmployee, setEditingEmployee] = useState<Employee | null>(null);
  const [deletingUser, setDeletingUser] = useState<UserProfile | null>(null);
  const [deleting, setDeleting] = useState(false);
  const visibleEmployees = useMemo(() => {
    const needle = search.toLocaleLowerCase();
    return employees.filter((employee) => (
      (!branchFilter || employee.branch === branchFilter)
      && `${employee.name} ${employee.document} ${employee.siigo_contract} ${employee.job}`.toLocaleLowerCase().includes(needle)
    ));
  }, [employees, branchFilter, search]);
  const visibleUsers = useMemo(() => {
    const needle = userSearch.toLocaleLowerCase();
    return users.filter((user) => (
      (!roleFilter || user.role === roleFilter)
      && `${user.name} ${user.email ?? ''} ${ROLE_LABELS[user.role]}`.toLocaleLowerCase().includes(needle)
    ));
  }, [users, userSearch, roleFilter]);
  const shownUser = desktop
    ? visibleUsers.find((user) => user.id === pickedUserId) ?? visibleUsers[0] ?? null
    : visibleUsers.find((user) => user.id === pickedUserId) ?? null;
  const shownEmployee = desktop
    ? visibleEmployees.find((employee) => employee.id === pickedEmployeeId) ?? visibleEmployees[0] ?? null
    : visibleEmployees.find((employee) => employee.id === pickedEmployeeId) ?? null;
  const rolesInUse = useMemo(() => {
    const roles = new Set(users.map((user) => user.role));
    return Object.entries(ROLE_LABELS).filter(([id]) => roles.has(id as Role));
  }, [users]);

  async function copyText(value: string) {
    try {
      await navigator.clipboard.writeText(value);
      push('Copiado.');
    } catch {
      push('No se pudo copiar.');
    }
  }

  async function removeUser() {
    if (!deletingUser) return;
    setDeleting(true);
    try {
      await userService.remove(deletingUser.id);
      await queryClient.invalidateQueries({ queryKey: queryKeys.users });
      if (editingUser?.id === deletingUser.id) {
        setEditingUser(null);
        if (createKind === 'users') setCreateKind(null);
      }
      push('Usuario eliminado.');
      setDeletingUser(null);
    } catch (err) {
      push(err instanceof Error ? err.message : 'No se pudo eliminar.');
    } finally {
      setDeleting(false);
    }
  }

  return (
    <div className="stack detail-page">
      <div className="heading">
        <div>
          <h1>Configuración</h1>
          <p className="admin-counts">{branches.length} sedes · {employees.length} responsables · {users.length} usuarios</p>
        </div>
        {desktop && section !== 'evidencias' ? (
          <button type="button" className="btn btn-primary" onClick={() => setCreateKind(section === 'usuarios' ? 'users' : section === 'responsables' ? 'employees' : 'branches')}>
            {section === 'usuarios' ? 'Nuevo usuario' : section === 'responsables' ? 'Nuevo responsable' : 'Nueva sede'}
          </button>
        ) : null}
      </div>

      <div className="notice-filters" role="tablist">
        <button type="button" className={`notice-filter${section === 'usuarios' ? ' active' : ''}`} onClick={() => setSection('usuarios')}>Usuarios</button>
        <button type="button" className={`notice-filter${section === 'responsables' ? ' active' : ''}`} onClick={() => setSection('responsables')}>Responsables</button>
        <button type="button" className={`notice-filter${section === 'sedes' ? ' active' : ''}`} onClick={() => setSection('sedes')}>Sedes</button>
        <button type="button" className={`notice-filter${section === 'evidencias' ? ' active' : ''}`} onClick={() => setSection('evidencias')}>Evidencias</button>
      </div>

      {section === 'usuarios' ? (
        <section className={`admin-split${shownUser && desktop ? ' has-detail' : ''}`}>
          {!(shownUser && !desktop) ? (
            <div className="admin-list">
              <input className="admin-search" type="search" value={userSearch} onChange={(event) => setUserSearch(event.target.value)} placeholder="Buscar nombre o correo" />
              <div className="notice-filters">
                <button type="button" className={`notice-filter${!roleFilter ? ' active' : ''}`} onClick={() => setRoleFilter('')}>Todos</button>
                {rolesInUse.map(([id, label]) => (
                  <button type="button" key={id} className={`notice-filter${roleFilter === id ? ' active' : ''}`} onClick={() => setRoleFilter(id)}>{label}</button>
                ))}
              </div>
              {visibleUsers.length ? visibleUsers.map((user) => (
                <button
                  type="button"
                  key={user.id}
                  className={`admin-row${shownUser?.id === user.id ? ' selected' : ''}`}
                  onClick={() => setPickedUserId(user.id)}
                >
                  <span>
                    <b>{user.name}</b>
                    <small>{ROLE_LABELS[user.role]} · {user.branches.map((id) => nameOf(branches, id)).join(', ') || 'Sin sede'}</small>
                  </span>
                  <span className="admin-row-meta">
                    {isInventedUserId(user.id) ? <span className="pill danger">Sin Firebase</span> : null}
                    <span className={`pill ${user.active ? 'ok' : 'danger'}`}>{user.active ? 'Activo' : 'Inactivo'}</span>
                  </span>
                </button>
              )) : <EmptyState message="No hay usuarios que coincidan." />}
              {!desktop ? <button type="button" className="btn btn-primary admin-create" onClick={() => setCreateKind('users')}>Nuevo usuario</button> : null}
            </div>
          ) : null}
          {shownUser ? (
            <aside className="admin-detail">
              {!desktop ? <button type="button" className="btn btn-ghost" onClick={() => setPickedUserId(null)}>Volver a la lista</button> : null}
              <h2>{shownUser.name}</h2>
              <p className="help">{ROLE_LABELS[shownUser.role]} · {shownUser.active ? 'Activo' : 'Inactivo'}</p>
              <div className="kv-list">
                <div className="kv-row"><span>Correo</span><b>{shownUser.email || '—'}</b></div>
                <div className="kv-row"><span>Sedes</span><b>{shownUser.branches.map((id) => nameOf(branches, id)).join(', ') || '—'}</b></div>
                <div className="kv-row"><span>UID</span><b className="uid">{shownUser.id}</b></div>
              </div>
              {isInventedUserId(shownUser.id) ? <p className="help">Este usuario no está en Firebase. Edítalo y ponle contraseña, o inhabilítalo.</p> : null}
              <div className="actions">
                <button type="button" className="btn btn-secondary" onClick={() => void copyText(shownUser.id)}>Copiar UID</button>
                <button type="button" className="btn btn-primary" onClick={() => setEditingUser(shownUser)}>Editar</button>
                {shownUser.id !== profile?.id ? <button type="button" className="btn btn-danger" onClick={() => setDeletingUser(shownUser)}>Eliminar</button> : null}
              </div>
            </aside>
          ) : null}
        </section>
      ) : null}

      {section === 'responsables' ? (
        <section className={`admin-split${shownEmployee && desktop ? ' has-detail' : ''}`}>
          {!(shownEmployee && !desktop) ? (
            <div className="admin-list">
              <div className="admin-toolbar">
                <input className="admin-search" type="search" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Nombre, cédula o contrato" />
                {desktop ? <button type="button" className="btn btn-secondary" onClick={() => setCreateKind('import')}>Subir archivo</button> : null}
              </div>
              <div className="notice-filters">
                <button type="button" className={`notice-filter${!branchFilter ? ' active' : ''}`} onClick={() => setBranchFilter('')}>Todas las sedes</button>
                {branches.map((branch) => (
                  <button type="button" key={branch.id} className={`notice-filter${branchFilter === branch.id ? ' active' : ''}`} onClick={() => setBranchFilter(branch.id)}>{branch.name}</button>
                ))}
              </div>
              {visibleEmployees.length ? visibleEmployees.map((employee) => (
                <button
                  type="button"
                  key={employee.id}
                  className={`admin-row${shownEmployee?.id === employee.id ? ' selected' : ''}`}
                  onClick={() => setPickedEmployeeId(employee.id)}
                >
                  <span>
                    <b>{employee.name}</b>
                    <small>{nameOf(branches, employee.branch)} · {employee.document || 'Sin cédula'}</small>
                  </span>
                  <span className={`pill ${employee.active ? 'ok' : 'danger'}`}>{employee.active ? 'Activo' : 'Inhabilitado'}</span>
                </button>
              )) : <EmptyState message="No hay responsables que coincidan." />}
              {!desktop ? (
                <div className="actions">
                  <button type="button" className="btn btn-secondary" onClick={() => setCreateKind('import')}>Subir archivo</button>
                  <button type="button" className="btn btn-primary" onClick={() => setCreateKind('employees')}>Nuevo responsable</button>
                </div>
              ) : null}
            </div>
          ) : null}
          {shownEmployee ? (
            <aside className="admin-detail">
              {!desktop ? <button type="button" className="btn btn-ghost" onClick={() => setPickedEmployeeId(null)}>Volver a la lista</button> : null}
              <h2>{shownEmployee.name}</h2>
              <p className="help">{nameOf(branches, shownEmployee.branch)} · {shownEmployee.active ? 'Activo' : 'Inhabilitado'}</p>
              <div className="kv-list">
                <div className="kv-row"><span>Cédula</span><b>{shownEmployee.document || '—'}</b></div>
                <div className="kv-row"><span>Contrato Siigo</span><b>{shownEmployee.siigo_contract || '—'}</b></div>
                <div className="kv-row"><span>Cargo</span><b>{shownEmployee.job || '—'}</b></div>
                <div className="kv-row"><span>Sede</span><b>{nameOf(branches, shownEmployee.branch)}</b></div>
              </div>
              <div className="actions">
                <button type="button" className="btn btn-primary" onClick={() => setEditingEmployee(shownEmployee)}>Editar</button>
              </div>
            </aside>
          ) : null}
        </section>
      ) : null}

      {section === 'evidencias' ? <CashPhotoLimitsSection /> : null}

      {section === 'sedes' ? (
        <section className="admin-branches">
          {branches.map((branch) => {
            const userCount = users.filter((user) => user.branches.includes(branch.id)).length;
            const peopleCount = employees.filter((employee) => employee.branch === branch.id).length;
            return (
              <article className="admin-branch" key={branch.id}>
                <h2>{branch.name}</h2>
                <p>{userCount} usuarios · {peopleCount} responsables</p>
                <small>{branch.id}</small>
              </article>
            );
          })}
          {!desktop ? <button type="button" className="btn btn-primary admin-create" onClick={() => setCreateKind('branches')}>Nueva sede</button> : null}
        </section>
      ) : null}

      <BranchModal open={createKind === 'branches'} onClose={() => setCreateKind(null)} />
      <EmployeeModal employee={createKind === 'employees' ? null : editingEmployee} open={createKind === 'employees' || Boolean(editingEmployee)} onClose={() => { setEditingEmployee(null); if (createKind === 'employees') setCreateKind(null); }} />
      <EmployeeImportModal open={createKind === 'import'} onClose={() => setCreateKind(null)} />
      <UserModal
        user={editingUser}
        open={Boolean(editingUser) || createKind === 'users'}
        onClose={() => { setEditingUser(null); if (createKind === 'users') setCreateKind(null); }}
        onAskDelete={(item) => {
          setEditingUser(null);
          if (createKind === 'users') setCreateKind(null);
          setDeletingUser(item);
        }}
      />
      <ConfirmDialog
        open={Boolean(deletingUser)}
        title="Eliminar usuario"
        message={deletingUser ? `Se quitará a ${deletingUser.name} de la app y de Firebase. Si tiene cuadres, gastos o bajas, no se puede borrar: inhabilítalo.` : ''}
        confirmLabel="Eliminar"
        danger
        busy={deleting}
        onClose={() => { if (!deleting) setDeletingUser(null); }}
        onConfirm={() => { void removeUser(); }}
      />
    </div>
  );
}

function BranchModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { push } = useToast();
  const { refreshProfile } = useAuth();
  const queryClient = useQueryClient();
  const [error, setError] = useState('');
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    try {
      await catalogService.saveBranch({ name: String(form.get('name')) });
      await queryClient.invalidateQueries({ queryKey: queryKeys.branches });
      await refreshProfile();
      push('Sede creada.');
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo guardar.');
    }
  }
  return (
    <Modal open={open} title="Nueva sede" onClose={onClose}>
      <form className="stack" onSubmit={(event) => void submit(event)}>
        <label className="field">Nombre<input name="name" required maxLength={150} /></label>
        {error ? <div className="error">{error}</div> : null}
        <div className="actions"><button type="button" className="btn btn-secondary" onClick={onClose}>Cerrar</button><button className="btn btn-primary">Guardar</button></div>
      </form>
    </Modal>
  );
}

function EmployeeModal({ employee, open, onClose }: { employee: Employee | null; open: boolean; onClose: () => void }) {
  const { branches } = useAuth();
  const { push } = useToast();
  const queryClient = useQueryClient();
  const [error, setError] = useState('');
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    try {
      await catalogService.saveEmployee({
        id: employee?.id,
        name: String(form.get('name')),
        document: String(form.get('document')),
        siigo_contract: String(form.get('siigo_contract') ?? ''),
        branch: String(form.get('branch')),
        job: String(form.get('job') || 'Sin asignar'),
        zone: form.get('zone') === 'Cocina' ? 'Cocina' : 'Servicio',
        active: form.get('active') === 'true',
      });
      await queryClient.invalidateQueries({ queryKey: queryKeys.employees });
      push('Responsable guardado.');
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo guardar.');
    }
  }
  return (
    <Modal open={open} title={employee ? 'Editar responsable' : 'Nuevo responsable'} onClose={onClose}>
      <form className="stack" key={employee?.id ?? 'new'} onSubmit={(event) => void submit(event)}>
        <label className="field">Nombre completo<input name="name" required defaultValue={employee?.name} /></label>
        <label className="field">Cédula<input name="document" required inputMode="numeric" defaultValue={employee?.document} placeholder="1030123456" /></label>
        <label className="field">N.° de contrato Siigo<input name="siigo_contract" defaultValue={employee?.siigo_contract} placeholder="CT-1001" /></label>
        <label className="field">Sede
          <select name="branch" defaultValue={employee?.branch || branches[0]?.id}>
            {branches.map((branch) => <option key={branch.id} value={branch.id}>{branch.name}</option>)}
          </select>
        </label>
        <label className="field">Estado
          <select name="active" defaultValue={String(employee?.active ?? true)}>
            <option value="true">Activo</option>
            <option value="false">Inhabilitado</option>
          </select>
        </label>
        <label className="field">Cargo <small>(opcional)</small>
          <input name="job" defaultValue={employee?.job} list="jobs" />
          <datalist id="jobs">
            {['Mesero', 'Cocinero', 'Auxiliar de cocina', 'Cajero', 'Administrador', 'Jefe de cocina', 'Jefe de servicio'].map((job) => <option key={job} value={job} />)}
          </datalist>
        </label>
        <label className="field">Zona
          <select name="zone" defaultValue={employee?.zone || 'Servicio'}>
            <option value="Servicio">Servicio</option>
            <option value="Cocina">Cocina</option>
          </select>
        </label>
        {error ? <div className="error">{error}</div> : null}
        <div className="actions"><button type="button" className="btn btn-secondary" onClick={onClose}>Cerrar</button><button className="btn btn-primary">Guardar</button></div>
      </form>
    </Modal>
  );
}

function EmployeeImportModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { push } = useToast();
  const queryClient = useQueryClient();
  const [error, setError] = useState('');
  const [result, setResult] = useState<EmployeeImportResult | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!open) {
      setError('');
      setResult(null);
    }
  }, [open]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const file = (event.currentTarget.elements.namedItem('file') as HTMLInputElement | null)?.files?.[0];
    if (!file) {
      setError('Selecciona un archivo CSV o TXT.');
      return;
    }
    setBusy(true);
    setError('');
    try {
      const csv = await file.text();
      const imported = await catalogService.importEmployees(csv);
      await queryClient.invalidateQueries({ queryKey: queryKeys.employees });
      setResult(imported);
      push(`Importación lista: ${imported.created} nuevos, ${imported.updated} actualizados.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo importar.');
    } finally {
      setBusy(false);
    }
  }

  function downloadTemplate() {
    const blob = new Blob([EMPLOYEE_TEMPLATE], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'responsables.csv';
    link.click();
    URL.revokeObjectURL(url);
  }

  return (
    <Modal open={open} title="Subir responsables" onClose={onClose}>
      <form className="stack" onSubmit={(event) => void submit(event)}>
        <p className="lead">Archivo plano CSV o TXT. Columnas: nombre, cc, contrato_siigo y sede (nombre o id).</p>
        <label className="field">
          Archivo
          <input name="file" type="file" accept=".csv,.txt,text/csv,text/plain" required />
        </label>
        <button type="button" className="btn btn-ghost" onClick={downloadTemplate}>Descargar plantilla</button>
        {result ? (
          <div className="note-block">
            <small>Resultado</small>
            <p>{result.created} creados · {result.updated} actualizados</p>
            {result.errors.length ? (
              <ul className="import-errors">
                {result.errors.map((item) => (
                  <li key={`${item.line}-${item.message}`}>Fila {item.line}: {item.message}</li>
                ))}
              </ul>
            ) : <p className="help">Sin errores.</p>}
          </div>
        ) : null}
        {error ? <div className="error">{error}</div> : null}
        <div className="actions">
          <button type="button" className="btn btn-secondary" onClick={onClose}>Cerrar</button>
          <button className="btn btn-primary" disabled={busy}>{busy ? 'Subiendo…' : 'Importar'}</button>
        </div>
      </form>
    </Modal>
  );
}

function UserModal({
  user,
  open,
  onClose,
  onAskDelete,
}: {
  user: UserProfile | null;
  open: boolean;
  onClose: () => void;
  onAskDelete: (user: UserProfile) => void;
}) {
  const { branches, profile } = useAuth();
  const { push } = useToast();
  const queryClient = useQueryClient();
  const [error, setError] = useState('');
  const [password, setPassword] = useState('');
  const [uid, setUid] = useState(user?.id ?? '');
  const [email, setEmail] = useState(user?.email ?? '');
  const [created, setCreated] = useState<{ email: string; password: string; name: string; uid: string; linked?: boolean } | null>(null);
  const [selectedBranches, setSelectedBranches] = useState<string[]>(user?.branches ?? []);

  useEffect(() => {
    setSelectedBranches(user?.branches ?? []);
    setPassword('');
    setUid(user?.id ?? '');
    setEmail(user?.email ?? '');
    setCreated(null);
    setError('');
  }, [user, open]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    try {
      const saved = await userService.save({
        id: user?.id,
        uid: uid.trim() || undefined,
        email: email.trim(),
        password: password || undefined,
        name: String(form.get('name')),
        role: String(form.get('role')) as Role,
        branches: selectedBranches,
        active: form.get('active') === 'true',
      });
      await queryClient.invalidateQueries({ queryKey: queryKeys.users });
      if (!user) {
        if (isInventedUserId(saved.id)) {
          setError('El servidor guardó el usuario sin crearlo en Firebase. No podrá entrar. Edítalo, ponle contraseña y vuelve a guardar cuando la API esté actualizada, o créalo de nuevo.');
          return;
        }
        setCreated({ email, password, name: saved.name, uid: saved.id, linked: saved.linked_existing });
        push(saved.linked_existing ? 'Se vinculó una cuenta que ya existía en Firebase.' : 'Usuario creado en Firebase.');
        return;
      }
      push(isInventedUserId(saved.id) ? 'Se guardó el perfil, pero sigue sin cuenta en Firebase.' : 'Usuario actualizado.');
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo guardar.');
    }
  }

  return (
    <Modal open={open} title={user ? 'Editar usuario' : 'Nuevo usuario'} onClose={onClose}>
      {created ? (
        <div className="stack">
          <div className="note-block">
            <small>{created.linked ? 'Cuenta vinculada' : 'Cuenta creada'}</small>
            <p><b>{created.name}</b> ya puede entrar con este correo y contraseña. Cópialos ahora; la contraseña no se vuelve a mostrar.</p>
          </div>
          <div className="kv-list">
            <div className="kv-row"><span>Correo</span><b>{created.email}</b></div>
            <div className="kv-row"><span>Contraseña</span><b>{created.password}</b></div>
            <div className="kv-row"><span>UID</span><b className="uid">{created.uid}</b></div>
          </div>
          <div className="actions"><button type="button" className="btn btn-primary" onClick={onClose}>Listo</button></div>
        </div>
      ) : (
        <form className="stack" key={user?.id ?? 'new'} onSubmit={(event) => void submit(event)}>
          <label className="field">
            Correo
            <input
              name="email"
              type="email"
              required
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              autoComplete="off"
              placeholder="cajero@nova.example.com"
            />
          </label>
          <label className="field">
            UID {user ? '' : <small>(opcional)</small>}
            <input
              value={uid}
              onChange={(event) => setUid(event.target.value)}
              spellCheck={false}
              autoComplete="off"
              placeholder={user ? user.id : 'Se asigna automáticamente al crear'}
            />
          </label>
          <p className="help">
            {user
              ? (isInventedUserId(user.id)
                ? 'Este UID no existe en Firebase. Puedes pegar el UID real o dejarlo y poner correo y contraseña para crear la cuenta.'
                : 'Puedes cambiarlo si necesitas corregirlo. Firebase no renombra una cuenta ya creada; úsalo para pegar el UID verdadero.')
              : 'Déjalo vacío para que Firebase lo asigne. Si ya tienes el UID, pégalo aquí.'}
          </p>
          <label className="field">Nombre<input name="name" required defaultValue={user?.name} /></label>
          <label className="field">
            {user ? 'Nueva contraseña (opcional)' : 'Contraseña temporal'}
            <div className="password-row">
              <input
                type="text"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                minLength={!user || isInventedUserId(user.id) ? 8 : undefined}
                required={!user || isInventedUserId(user.id)}
                placeholder={user && !isInventedUserId(user.id) ? 'Dejar vacío para no cambiarla' : 'Mínimo 8 caracteres'}
              />
              <button type="button" className="btn btn-secondary" onClick={() => setPassword(generatePassword())}>Generar</button>
            </div>
          </label>
          <label className="field">Rol
            <select name="role" defaultValue={user?.role || 'cajero'}>
              {Object.entries(ROLE_LABELS).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
            </select>
          </label>
          <MultiSelect label="Sedes asignadas" items={branches} values={selectedBranches} onChange={setSelectedBranches} />
          <label className="field">Estado
            <select name="active" defaultValue={String(user?.active ?? true)}>
              <option value="true">Activo</option>
              <option value="false">Inactivo</option>
            </select>
          </label>
          {user && user.id === profile?.id ? <p className="help">No puedes modificar ni eliminar tu propio acceso.</p> : null}
          {error ? <div className="error">{error}</div> : null}
          <div className="actions">
            {user && user.id !== profile?.id ? (
              <button type="button" className="btn btn-danger" onClick={() => onAskDelete(user)}>Eliminar</button>
            ) : null}
            <button type="button" className="btn btn-secondary" onClick={onClose}>Cerrar</button>
            <button className="btn btn-primary">{user ? 'Guardar' : 'Crear usuario'}</button>
          </div>
        </form>
      )}
    </Modal>
  );
}
