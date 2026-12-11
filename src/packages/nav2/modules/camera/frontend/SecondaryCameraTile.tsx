import { useEffect, useMemo, useState } from "react";
import { CameraStreamSurface, type CameraStreamStatus } from "../../../shared/CameraStreamSurface";
import type { CameraStreamRuntimeConfig } from "../../../shared/cameraStreamConfig";

export function SecondaryCameraTile({ title, description, config, url, startRequest = 0, enabled = true }: {
  title: string; description: string; config: CameraStreamRuntimeConfig; url: string; startRequest?: number; enabled?: boolean;
}): JSX.Element {
  const [requested, setRequested] = useState(false);
  const [status, setStatus] = useState<CameraStreamStatus | null>(null);
  useEffect(() => {
    if (!enabled) {
      setRequested(false);
      setStatus(null);
    } else if (startRequest > 0) {
      setRequested(true);
    }
  }, [enabled, startRequest]);

  const stream = useMemo(() => ({ ...config, transport: "webrtc" as const, webrtcUrl: url, webrtcReceiveAudio: true }), [config, url]);
  return <section className="cv-secondary-tile" aria-label={`Cámara ${title}`}>
    <header><div><strong>{title}</strong><span>{description}</span></div>
      {enabled && url && <button type="button" onClick={() => setRequested(value => !value)}>{requested ? "Detener" : "Ver video"}</button>}
    </header>
    <div className="cv-secondary-video">
      {enabled && url && requested && <CameraStreamSurface isActive config={stream} className="cv-secondary-frame" alt={`Cámara ${title}`} onStatusChange={setStatus} />}
      {!enabled ? <p>Conectá el robot para ver el video</p> : !url ? <p>Cámara pendiente de conectar</p> : !requested ? <p>Video pausado</p> : !status?.connected ? <p>{status?.error ? "Sin señal · reintentando" : "Conectando…"}</p> : null}
    </div>
  </section>;
}
