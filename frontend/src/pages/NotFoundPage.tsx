import { Link } from 'react-router-dom';

export function NotFoundPage() {
  return (
    <div className="error-state">
      <div>
        <h1>Página no encontrada</h1>
        <p>La ruta no existe o ya no está disponible.</p>
        <p><Link className="btn btn-primary" to="/app">Volver al resumen</Link></p>
      </div>
    </div>
  );
}
