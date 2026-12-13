import { applyEvent, localDate } from './domain/workflow.mjs';

const classroomEvents = new Set(['assess', 'confirm', 'group', 'schedule', 'groupSchedule', 'complete', 'miss', 'reassess', 'attendance', 'logTime']);
const cacheLifetime = 12 * 60 * 60 * 1000;
const storageName = 'shiksha-setu-classroom';
let active = null;
let latest = null;
let pendingSync = null;
let network = navigator.onLine;
let database;
let state = {online: network, pending: 0, conflicts: [], syncing: false, updatedAt: null};

function changed(update) {
  state = {...state, ...update};
  window.dispatchEvent(new CustomEvent('setu-sync', {detail: getSyncStatus()}));
}

export function getSyncStatus() {
  return structuredClone(state);
}

function db() {
  database ??= new Promise((resolve, reject) => {
    const request = indexedDB.open(storageName, 1);
    request.onupgradeneeded = () => {
      const database = request.result;
      database.createObjectStore('session');
      database.createObjectStore('views');
      const queue = database.createObjectStore('queue', {keyPath: 'seq', autoIncrement: true});
      queue.createIndex('actor', 'actor');
      queue.createIndex('event', 'event.id', {unique: true});
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(new Error('Classroom storage is unavailable in this browser.'));
  });
  return database;
}

async function transact(names, mode, run) {
  const database = await db();
  return new Promise((resolve, reject) => {
    const tx = database.transaction(names, mode);
    const result = run(tx);
    tx.oncomplete = () => resolve(result?.result);
    tx.onerror = tx.onabort = () => reject(tx.error || new Error('The classroom entry could not be saved.'));
  });
}

const read = (store, key) => transact(store, 'readonly', tx => tx.objectStore(store).get(key));
const put = (store, value, key) => transact(store, 'readwrite', tx => tx.objectStore(store).put(value, key));
const remove = (store, key) => transact(store, 'readwrite', tx => tx.objectStore(store).delete(key));
const scope = user => JSON.stringify([user.workspaceId || 'local', user.id, user.role, user.schoolId || '']);
const entries = actor => transact('queue', 'readonly', tx => tx.objectStore('queue').index('actor').getAll(actor));

async function reportQueue(user = active) {
  const rows = user ? await entries(scope(user)) : [];
  const conflicts = rows.filter(row => row.error).map(row => ({
    id: row.event.id, type: row.event.type, payload: row.event.payload, message: row.error
  }));
  changed({pending: rows.length, conflicts, online: network && navigator.onLine});
  return rows;
}

async function api(path, options = {}) {
  const {actor, body} = options;
  const headers = {};
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  if (actor) {
    headers['X-Setu-Actor'] = actor.id;
    if (actor.workspaceId) headers['X-Setu-Workspace'] = actor.workspaceId;
  }
  let response;
  try {
    response = await fetch('/api/' + path, {
      method: body !== undefined ? 'POST' : 'GET', headers, credentials: 'same-origin', cache: 'no-store',
      body: body !== undefined ? JSON.stringify(body) : undefined, signal: AbortSignal.timeout(9000)
    });
  } catch {
    network = false;
    changed({online: false});
    throw Object.assign(new Error('Connection unavailable.'), {offline: true});
  }
  network = true;
  if (!state.online) changed({online: true});
  const result = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw Object.assign(new Error(typeof result.error === 'string' ? result.error : result.message || 'The server could not save this change.'), {status: response.status});
  }
  return result;
}

async function clearSession(signedOut = false) {
  active = null;
  latest = null;
  await transact(['session', 'views'], 'readwrite', tx => {
    tx.objectStore('views').clear();
    tx.objectStore('session').put({signedOut}, 'active');
  });
  changed({pending: 0, conflicts: [], updatedAt: null});
}

async function remember(view) {
  const user = view.user;
  const now = Date.now();
  const actor = scope(user);
  await transact(['views', 'session'], 'readwrite', tx => {
    const cache = tx.objectStore('views');
    cache.clear();
    if (user.role === 'teacher') cache.put({saved: now, view}, actor);
    tx.objectStore('session').put({user}, 'active');
  });
  active = user;
  latest = view;
  changed({updatedAt: new Date(now).toISOString()});
}

async function requireClean() {
  if (pendingSync) await pendingSync;
  const session = await read('session', 'active');
  const actor = active || session?.user;
  if (actor && (await entries(scope(actor))).length) {
    throw new Error('Sync pending classroom entries or discard conflicts before changing this session.');
  }
}

export async function login(username, password) {
  await requireClean();
  const {user} = await api('login', {body: {username, password}});
  await clearSession();
  active = user;
  await put('session', {user}, 'active');
  return user;
}

export async function logout() {
  await requireClean();
  // Revoke the HttpOnly cookie at the server before clearing the local session.
  await api('logout', {body: {}});
  await clearSession(true);
}

export async function reset() {
  await requireClean();
  const {user} = await api('reset', {body: {}});
  await clearSession();
  active = user;
  await put('session', {user}, 'active');
  return user;
}

function overlay(view, rows) {
  if (!rows.length) return view;
  const current = structuredClone(view);
  for (const row of rows) {
    if (row.error) break;
    try {
      applyEvent(current, current.user, row.event);
    } catch {
      // The queue screen keeps the entry until the server validates it.
      break;
    }
  }
  return current;
}

async function cached(user) {
  if (!user || user.role !== 'teacher') throw new Error('Sign in online to open a classroom.');
  const item = await read('views', scope(user));
  if (!item || Date.now() - item.saved > cacheLifetime) {
    if (item) await remove('views', scope(user));
    throw new Error('Reconnect to refresh the classroom. Offline access lasts 12 hours after the last sync.');
  }
  active = user;
  latest = item.view;
  return item.view;
}

export async function getView() {
  const session = await read('session', 'active');
  if (session?.signedOut) throw Object.assign(new Error('Sign in to continue.'), {status: 401});
  let view;
  try {
    if (!navigator.onLine) throw Object.assign(new Error('Offline'), {offline: true});
    view = await api('view');
    await remember(view);
  } catch (error) {
    if (!error.offline) {
      if (error.status === 401 || error.status === 403) {
        // Keep only the queue for a later authenticated return; erase cached names.
        await clearSession(true);
      }
      throw error;
    }
    network = false;
    view = await cached(session?.user);
  }
  const rows = await reportQueue(view.user);
  if (rows.length && network && navigator.onLine && !rows[0].error && !pendingSync) {
    window.setTimeout(() => sync().catch(() => {}), 0);
  }
  return overlay(view, rows);
}

function expectedRecord(view, type, payload) {
  const targets = {
    confirm: ['assessments', payload.assessmentId, ['confirmed']],
    schedule: ['assessments', payload.assessmentId, ['confirmed']],
    complete: ['cycles', payload.cycleId, ['status', 'reassessmentId', 'completedDate']],
    miss: ['cycles', payload.cycleId, ['status', 'reassessmentId', 'completedDate']],
    reassess: ['cycles', payload.cycleId, ['status', 'reassessmentId', 'completedDate']]
  };
  const keys = targets[type];
  if (!keys) return undefined;
  const [table, id, fields] = keys;
  const initial = view[table]?.find(item => item.id === id);
  if (!initial) return undefined;
  const record = Object.fromEntries(fields.map(field => [field, initial[field] ?? null]));
  return {table, id, record};
}

export async function mutate(type, payload) {
  if (!active || !latest) throw new Error('Open your workspace before making a change.');
  const actor = active;
  const session = await read('session', 'active');
  if (!session?.user || scope(session.user) !== scope(actor)) throw new Error('The signed-in account changed. Reload this workspace.');
  const rows = await entries(scope(actor));
  const event = {id: crypto.randomUUID(), type, payload: structuredClone(payload)};
  if (['assess', 'complete', 'miss', 'reassess', 'attendance', 'logTime'].includes(type)) event.payload.date ??= localDate();
  const offlineEligible = actor.role === 'teacher' && classroomEvents.has(type);
  const current = overlay(latest, rows);
  event.expected = expectedRecord(current, type, payload);
  if (navigator.onLine && !rows.length) {
    try {
      const response = await api('events', {actor, body: event});
      return response.result;
    } catch (error) {
      if (!error.offline) throw error;
    }
  }
  if (!offlineEligible) throw new Error('Reconnect and sync classroom entries before performing this action.');
  if (rows.some(row => row.error)) throw new Error('Review the sync conflict before recording another entry.');
  await cached(actor);
  // Only acknowledge an offline recording after both validation and durable write.
  const result = applyEvent(structuredClone(current), actor, event);
  await put('queue', {actor: scope(actor), event, created: new Date().toISOString()});
  await reportQueue(actor);
  return {...result, id: result?.id || event.id, queued: true};
}

async function flush() {
  if (!active || !navigator.onLine) return;
  const actor = active;
  const rows = await entries(scope(actor));
  if (!rows.length) return;
  const serverView = await api('view');
  if (scope(serverView.user) !== scope(actor)) throw new Error('Sign in to the original classroom to synchronise these entries.');
  for (const row of rows) {
    if (row.error) break;
    try {
      await api('events', {actor, body: row.event});
    } catch (error) {
      if (!error.offline && [400, 403, 404, 409, 422].includes(error.status)) {
        await put('queue', {...row, error: error.message});
      }
      break;
    }
    // Refresh before removing the event. An interrupted replay safely repeats
    // the same UUID and can reconstruct the authoritative snapshot later.
    const view = await api('view');
    if (scope(view.user) !== scope(actor)) throw new Error('The signed-in workspace changed during sync.');
    await remember(view);
    await remove('queue', row.seq);
  }
}

export function sync() {
  if (pendingSync) return pendingSync;
  changed({syncing: true});
  pendingSync = (async () => {
    try {
      if (navigator.locks) await navigator.locks.request('setu-classroom-sync', flush);
      else await flush();
    } finally {
      await reportQueue();
      pendingSync = null;
      changed({syncing: false});
    }
  })();
  return pendingSync;
}

async function conflict(id) {
  const row = active && (await entries(scope(active))).find(item => item.event.id === id && item.error);
  if (!row) throw new Error('This conflict is no longer pending.');
  return row;
}

export async function discardConflict(id) {
  const row = await conflict(id);
  await remove('queue', row.seq);
  await reportQueue();
  await sync();
}

export async function retryConflict(id) {
  const row = await conflict(id);
  const view = await api('view');
  if (scope(view.user) !== row.actor) throw new Error('Sign in to the original classroom to review this conflict.');
  const event = {...row.event, expected: expectedRecord(view, row.event.type, row.event.payload)};
  // Rebasing is explicit and all workflow transitions are validated again.
  applyEvent(structuredClone(view), view.user, event);
  await put('queue', {...row, event, error: null});
  await sync();
}

window.addEventListener('online', () => {
  network = true;
  changed({online: true});
  sync().catch(() => {});
});
window.addEventListener('offline', () => { network = false; changed({online: false}); });
if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('/sw.js').catch(error => console.warn('Offline shell unavailable:', error.message));
}
