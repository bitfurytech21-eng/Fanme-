import type { InferenceServiceStatus } from './types';

function isBlockedMetadataHost(hostname: string): boolean {
  const lower = hostname.toLowerCase();
  return lower === '169.254.169.254' || lower === 'metadata.google.internal' || lower.endsWith('.internal');
}

export function getPersonaLiveBaseUrl(): string | null {
  const raw = process.env.PERSONALIVE_API_URL?.trim();
  if (!raw) return null;
  try {
    const parsed = new URL(raw);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return null;
    if (isBlockedMetadataHost(parsed.hostname)) return null;
    return parsed.origin + parsed.pathname.replace(/\/+$/, '');
  } catch { return null; }
}

export function getPersonaLiveHeaders(): Record<string, string> {
  const headers: Record<string, string> = {};
  const apiKey = process.env.PERSONALIVE_API_KEY?.trim();
  if (apiKey) headers.Authorization = `Bearer ${apiKey}`;
  return headers;
}

export async function queryPersonaLiveStatus(): Promise<InferenceServiceStatus> {
  const baseUrl = getPersonaLiveBaseUrl();
  if (!baseUrl) {
    return {
      configured: false,
      reachable: false,
      engine: 'LivePortrait (KlingAIResearch)',
      gpuAvailable: false,
      liveStreamingSupported: false,
      message: 'LivePortrait inference service is not configured. Set PERSONALIVE_API_URL to connect the LivePortrait worker.',
    };
  }

  const startedAt = Date.now();
  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 4500);
    const response = await fetch(`${baseUrl}/health`, {
      headers: getPersonaLiveHeaders(), signal: controller.signal, cache: 'no-store',
    });
    clearTimeout(timeout);
    const latencyMs = Date.now() - startedAt;
    if (!response.ok) {
      return { configured: true, reachable: false, engine: 'LivePortrait (KlingAIResearch)', gpuAvailable: false, liveStreamingSupported: false, latencyMs, message: `LivePortrait worker responded with HTTP ${response.status}.` };
    }
    const payload = await response.json() as {
      ready?: boolean;
      device?: string;
      gpu_available?: boolean;
      gpu_name?: string;
      vram_total_gb?: number;
      live_streaming_supported?: boolean;
      weights_loaded?: boolean;
    };
    const device = payload.device || (payload.gpu_available ? 'cuda' : 'cpu');
    return {
      configured: true,
      reachable: true,
      engine: 'LivePortrait (KlingAIResearch)',
      gpuAvailable: Boolean(payload.gpu_available),
      device: device === 'cuda' ? 'cuda' : 'cpu',
      ready: Boolean(payload.ready),
      weightsLoaded: Boolean(payload.weights_loaded),
      gpuName: payload.gpu_name,
      vramTotalGb: payload.vram_total_gb,
      liveStreamingSupported: Boolean(payload.live_streaming_supported),
      latencyMs,
      message: payload.ready
        ? `Connected to LivePortrait (${device.toUpperCase()} inference).`
        : 'LivePortrait service is online, but pretrained model files or inference runtime are not ready.',
    };
  } catch (error) {
    return { configured: true, reachable: false, engine: 'LivePortrait (KlingAIResearch)', gpuAvailable: false, liveStreamingSupported: false, message: error instanceof Error ? `Unable to reach LivePortrait worker: ${error.message}` : 'Unable to reach LivePortrait worker.' };
  }
}
