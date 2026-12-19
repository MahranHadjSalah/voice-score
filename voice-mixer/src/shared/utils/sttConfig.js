// Persistent local Whisper STT configuration shared between the Mixer
// page (which runs the engine) and the Settings page (which edits the
// configuration). The values live in localStorage under `vm_local_stt_config`.

export const DEFAULT_STT_CONFIG = {
  whisperPath: '',
  modelPath: '',
  language: 'auto',
  translate: false,
  chunkSeconds: 3,
  overlapSeconds: 1,
  initialPrompt: '',
};

const STORAGE_KEY = 'vm_local_stt_config';

export function loadSttConfig() {
  try {
    return {
      ...DEFAULT_STT_CONFIG,
      ...JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}'),
    };
  } catch {
    return { ...DEFAULT_STT_CONFIG };
  }
}

export function saveSttConfig(cfg) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(cfg));
  } catch {}
}
