import type { InferenceServiceStatus } from './types';

function isBlockedMetadataHost(hostname: string): boolean {
  const lower = hostname.toLowerCase();
  return (
    lower === '169.254.169.254' ||
    lower === 'metadata.google.internal' ||
    lower.endsWith('.internal')
  );
}

export function getPersonaLiveBaseUrl(): string | null {
  const raw = process.env.PERSONALIVE_API_URL?.trim();
  if (!raw) return null;
  try {
    const parsed = new URL(raw);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return null;
    }
    if (isBlockedMetadataHost(parsed.hostname)) {
      return null;
    }
    return parsed.origin + parsed.pathname.replace(/\/+$/, '');
  } catch {
    return null;
  }
}

export function getPersonaLiveHeaders(): Record<string, string> {
  const headers: Record<string, string> = {};
  const apiKey = process.env.PERSONALIVE_API_KEY?.trim();
  if (apiKey) {
    headers['Authorization'] = `Bearer ${apiKey}`;
  }
  return headers;
}

export async function queryPersonaLiveStatus(): Promise<InferenceServiceStatus> {
  const baseUrl = getPersonaLiveBaseUrl();
  if (!baseUrl) {
    return {
      configured: false,
      reachable: false,
      engine: 'PersonaLive (GVCLab)',
      gpuAvailable: false,
      liveStreamingSupported: false,
      message:
        'GPU inference service is not configured. Set PERSONALIVE_API_URL in environment secrets to connect your Python FastAPI PersonaLive PyTorch worker.',
    };
  }

  const startedAt = Date.now();
  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 4500);
    const response = await fetch(`${baseUrl}/health`, {
      headers: getPersonaLiveHeaders(),
      signal: controller.signal,
      cache: 'no-store',
    });
    clearTimeout(timeout);
    const latencyMs = Date.now() - startedAt;

    if (!response.ok) {
      return {
        configured: true,
        reachable: false,
        engine: 'PersonaLive (GVCLab)',
        gpuAvailable: false,
        liveStreamingSupported: false,
        latencyMs,
        message: `PersonaLive worker responded with HTTP ${response.status}.`,
      };
    }

    const payload = (await response.json()) as {
      gpu_available?: boolean;
      gpu_name?: string;
      vram_total_gb?: number;
      live_streaming_supported?: boolean;
      weights_loaded?: boolean;
    };

    return {
      configured: true,
      reachable: true,
      engine: 'PersonaLive (GVCLab)',
      gpuAvailable: Boolean(payload.gpu_available),
      gpuName: payload.gpu_name,
      vramTotalGb: payload.vram_total_gb,
      liveStreamingSupported: Boolean(payload.live_streaming_supported),
      latencyMs,
      message: payload.gpu_available
        ? `Connected to PersonaLive GPU worker (${payload.gpu_name || 'CUDA'}).`
        : 'Connected to PersonaLive worker, but CUDA GPU acceleration is unavailable.',
    };
  } catch (error) {
    return {
      configured: true,
      reachable: false,
      engine: 'PersonaLive (GVCLab)',
      gpuAvailable: false,
      liveStreamingSupported: false,
      message:
        error instanceof Error
          ? `Unable to reach PersonaLive worker: ${error.message}`
          : 'Unable to reach PersonaLive worker.',
    };
  }
}
