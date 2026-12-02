import { BrandLoader } from '@/components/BrandLoader';

interface LoadingScreenProps {
  message?: string;
}

export function LoadingScreen({ message = 'Cargando…' }: LoadingScreenProps) {
  return (
    <div className="loading-screen">
      <BrandLoader message={message} />
    </div>
  );
}
