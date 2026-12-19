import { useState, useEffect, useRef } from 'react';
import { vmSessionStart, vmSessionAuth, vmHeartbeat, vmCallEnd } from '../api/desktopApi.js';

const APP_VERSION = '1.0.0';
const HEARTBEAT_INTERVAL = 30_000;

function generateUUID() {
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    return (c === 'x' ? r : (r & 0x3) | 0x8).toString(16);
  });
}

function getMachineId() {
  let id = localStorage.getItem('vm_machine_id');
  if (!id) {
    id = generateUUID();
    localStorage.setItem('vm_machine_id', id);
  }
  return id;
}

export function useSession(isOnline = false) {
  const sessionId = useRef(generateUUID());
  const machineId = useRef(getMachineId());
  const machineName = useRef(navigator.userAgent.slice(0, 60) || 'Desktop');
  const heartbeatRef = useRef(null);

  const [status, setStatus] = useState('idle');

  useEffect(() => {
    const sid = sessionId.current;
    const mid = machineId.current;
    const mname = machineName.current;

    async function init() {
      try {
        await vmSessionStart(sid, mid, mname);
        if (isOnline) {
          await vmSessionAuth(sid, mid);
        }
      } catch {
        // silently ignore — desktop may work offline
      }
    }

    init();

    // Heartbeat every 30s
    heartbeatRef.current = setInterval(async () => {
      try {
        await vmHeartbeat(mid, mname, APP_VERSION);
      } catch {
        // ignore
      }
    }, HEARTBEAT_INTERVAL);

    // On window close
    const handleUnload = () => {
      try {
        vmCallEnd(sid);
      } catch {
        // best-effort
      }
    };
    window.addEventListener('beforeunload', handleUnload);

    return () => {
      clearInterval(heartbeatRef.current);
      window.removeEventListener('beforeunload', handleUnload);
    };
  }, [isOnline]);

  return {
    sessionId: sessionId.current,
    machineId: machineId.current,
    status,
    setStatus,
  };
}
