// Check if Tauri is available
export const isTauriAvailable = () => {
  try {
    return typeof window !== 'undefined' && window.__TAURI__ !== undefined;
  } catch {
    return false;
  }
};

// Lazy load Tauri APIs only when available
let tauriApis = null;

export const getTauriApis = async () => {
  if (tauriApis) return tauriApis;
  
  if (!isTauriAvailable()) {
    return {
      dialog: {
        open: async () => null,
        save: async () => null,
      },
      core: {
        invoke: async () => null,
      },
      event: {
        listen: async () => () => {},
      },
    };
  }

  try {
    const dialog = await import('@tauri-apps/plugin-dialog');
    const { invoke } = await import('@tauri-apps/api/core');
    const event = await import('@tauri-apps/api/event');

    tauriApis = {
      dialog,
      core: { invoke },
      event,
    };
    return tauriApis;
  } catch (err) {
    console.warn('Tauri APIs not available, using browser mode fallbacks', err);
    return {
      dialog: {
        open: async () => null,
        save: async () => null,
      },
      core: {
        invoke: async () => null,
      },
      event: {
        listen: async () => () => {},
      },
    };
  }
};

// Fallback implementations for browser mode
export const dialogFallbacks = {
  open: async () => null,
  save: async () => null,
};

export const invokeFallback = async () => null;

export const listenFallback = async () => () => {};
