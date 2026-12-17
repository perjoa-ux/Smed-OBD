const ACTIVE_MS = 15000;
const READING_MS = 180000;
const CLOCK_SKEW_MS = 5000;
const MAX_SESSION_MS = 30 * 60000;
const MAX_ROWS = 320;

export function createLiveReadings({ allowProfile, now = Date.now }) {
  let active = null;
  let newestStart = 0;
  const missing = () => ({ status: 'unavailable', reason: 'no_fresh_live_session', readings: [] });
  function ingest(data) {
    const t = now();
    if (data === null || typeof data !== 'object'
        || typeof data.id !== 'string' || !/^[0-9a-f-]{36}$/.test(data.id)
        || !Number.isSafeInteger(data.startedAt) || !Number.isSafeInteger(data.seq)
        || data.seq < 1 || data.seq > 1000000 || data.startedAt > t + CLOCK_SKEW_MS
        || data.startedAt < t - MAX_SESSION_MS) return { status: 400 };
    if (data.stop === true) {
      if (data.startedAt < newestStart || (active && data.startedAt === newestStart && active.id !== data.id)) return { status: 409 };
      newestStart = data.startedAt;
      active = null;
      return { status: 200 };
    }
    if (!Array.isArray(data.rows) || data.rows.length < 1 || data.rows.length > 12) return { status: 400 };
    const rows = new Map();
    for (const row of data.rows) {
      if (!row || typeof row.command !== 'string' || typeof row.hex !== 'string'
          || !/^(?:01|21)[0-9A-F]{2}$/.test(row.command) || !/^(?:[0-9A-F]{2}){3,128}$/.test(row.hex)
          || !Number.isSafeInteger(row.at) || row.at > t + CLOCK_SKEW_MS
          || row.at < t - ACTIVE_MS || row.at < data.startedAt) return { status: 400 };
      const local = row.command.startsWith('21');
      if ((local && !allowProfile(row.command))
          || (!local && (parseInt(row.command.slice(2), 16) % 32 === 0))
          || !row.hex.startsWith((local ? '61' : '41') + row.command.slice(2))
          || rows.has(row.command)) return { status: 400 };
      rows.set(row.command, { command: row.command, at: row.at, hex: row.hex,
        format: local ? 'unverified_mitsubishi_raw' : 'standard_obd_raw' });
    }
    if (!active || active.id !== data.id) {
      if (data.startedAt <= newestStart || data.startedAt < t - ACTIVE_MS) return { status: 409 };
      newestStart = data.startedAt;
      active = { id: data.id, startedAt: data.startedAt, seq: 0, rows: new Map(), receivedAt: 0 };
    }
    if (active.startedAt !== data.startedAt || data.seq <= active.seq) return { status: 409 };
    for (const [k, value] of active.rows) if (value.at < t - READING_MS) active.rows.delete(k);
    if (new Set([...active.rows.keys(), ...rows.keys()]).size > MAX_ROWS) return { status: 400 };
    for (const [k, value] of rows) {
      if ((active.rows.get(k)?.at ?? 0) <= value.at) active.rows.set(k, value);
    }
    active.seq = data.seq;
    active.receivedAt = t;
    return { status: 200 };
  }
  function snapshot() {
    const t = now();
    if (!active) return missing();
    if (t - active.receivedAt > ACTIVE_MS) { active = null; return missing(); }
    const readings = [...active.rows.values()].filter(r => r.at >= t - READING_MS)
      .sort((a,b) => a.command.localeCompare(b.command));
    if (!readings.length) return missing();
    return { status: 'active', session_started_at: new Date(active.startedAt).toISOString(),
      last_received_at: new Date(active.receivedAt).toISOString(), count: readings.length,
      readings: readings.map(({at,...row}) => ({...row, collected_at:new Date(at).toISOString(),
        age_seconds: Math.max(0, Math.floor((t-at)/1000))})) };
  }
  return { ingest, snapshot };
}
