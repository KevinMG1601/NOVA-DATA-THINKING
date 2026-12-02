import { useEffect, useRef, useState } from 'react';

interface CameraCaptureProps {
  open: boolean;
  onClose: () => void;
  onCapture: (file: File) => void;
}

export function CameraCapture({ open, onClose, onCapture }: CameraCaptureProps) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const [error, setError] = useState('');
  const [facing, setFacing] = useState<'environment' | 'user'>('environment');

  useEffect(() => {
    if (!open) return undefined;
    setError('');
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    let cancelled = false;

    async function start() {
      stopStream();
      if (!navigator.mediaDevices?.getUserMedia) {
        setError('Este celular no permite la cámara dentro de la app. Usa la cámara del celular o la galería.');
        return;
      }
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          audio: false,
          video: {
            facingMode: { ideal: facing },
            width: { ideal: 1280 },
            height: { ideal: 720 },
          },
        });
        if (cancelled) {
          stream.getTracks().forEach((track) => track.stop());
          return;
        }
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play().catch(() => undefined);
        }
      } catch {
        setError('No se pudo abrir la cámara. Revisa el permiso o usa la cámara del celular.');
      }
    }

    void start();
    return () => {
      cancelled = true;
      document.body.style.overflow = previous;
      stopStream();
    };
  }, [open, facing]);

  function stopStream() {
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
    if (videoRef.current) videoRef.current.srcObject = null;
  }

  function capture() {
    const video = videoRef.current;
    if (!video || !video.videoWidth) {
      setError('Espera a que la cámara enfoque y vuelve a intentar.');
      return;
    }
    const canvas = document.createElement('canvas');
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    const context = canvas.getContext('2d');
    if (!context) return;
    context.drawImage(video, 0, 0);
    canvas.toBlob((blob) => {
      if (!blob) {
        setError('No se pudo guardar la foto.');
        return;
      }
      const file = new File([blob], `foto-${Date.now()}.jpg`, { type: 'image/jpeg' });
      stopStream();
      onCapture(file);
      onClose();
    }, 'image/jpeg', 0.82);
  }

  if (!open) return null;
  return (
    <div className="camera-overlay" role="dialog" aria-modal="true" aria-label="Cámara">
      <div className="camera-stage">
        <video ref={videoRef} autoPlay playsInline muted />
        {error ? <p className="camera-error">{error}</p> : null}
      </div>
      <div className="camera-toolbar">
        <button type="button" className="btn btn-ghost" onClick={onClose}>Cancelar</button>
        <button type="button" className="btn btn-primary camera-capture-btn" onClick={capture}>
          Capturar foto
        </button>
        <button
          type="button"
          className="btn btn-ghost"
          onClick={() => setFacing((current) => current === 'environment' ? 'user' : 'environment')}
        >
          Girar
        </button>
      </div>
    </div>
  );
}
