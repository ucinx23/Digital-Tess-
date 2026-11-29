import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ONE_DAY_MS,
  changeLocalCredentials,
  clearLocalSession,
  getActiveLocalSession,
  getLocalAuthStatus,
  hashLocalSecret,
  loginLocalAuth,
  setupLocalAuth,
  verifyLocalAdminPassword,
  verifyLocalDeletePin,
  verifyLocalSecret,
  type AuthStorageAdapter,
} from '../services/localAuth';

function createMemoryAdapter(): AuthStorageAdapter {
  const map = new Map<string, unknown>();
  return {
    async load<T>(key: string): Promise<T | null> {
      return (map.get(key) as T) ?? null;
    },
    async save<T>(key: string, value: T): Promise<void> {
      map.set(key, value);
    },
    async remove(key: string): Promise<void> {
      map.delete(key);
    },
  };
}

test('hashLocalSecret & verifyLocalSecret derive salted PBKDF2 hashes cleanly', async () => {
  const h1 = await hashLocalSecret('rahasiaRT2026');
  const h2 = await hashLocalSecret('rahasiaRT2026');
  assert.notEqual(h1.salt, h2.salt);
  assert.notEqual(h1.hash, h2.hash);
  assert.equal(await verifyLocalSecret('rahasiaRT2026', h1), true);
  assert.equal(await verifyLocalSecret('salah123', h1), false);
});

test('offline setup, 1-day remember session, expiration, logout, PIN verification, and credential update', async () => {
  const store = createMemoryAdapter();
  const t0 = 1_700_000_000_000;

  // Initially unconfigured
  assert.equal((await getLocalAuthStatus(store)).configured, false);
  assert.equal((await getActiveLocalSession(store, t0)).authenticated, false);

  // First-run setup with rememberOneDay = true
  const setupRes = await setupLocalAuth(
    {
      password: 'adminRT04',
      deletePin: '123456',
      operatorName: 'Rizal Anggara',
      rememberOneDay: true,
    },
    store,
    t0
  );
  assert.equal(setupRes.ok, true);
  assert.equal(setupRes.operatorName, 'Rizal Anggara');
  assert.equal(setupRes.expiresAt, t0 + ONE_DAY_MS);

  // Status configured & active session valid within 24 hours
  assert.equal((await getLocalAuthStatus(store)).configured, true);
  const sessValid = await getActiveLocalSession(store, t0 + ONE_DAY_MS - 1000);
  assert.equal(sessValid.authenticated, true);
  assert.equal(sessValid.operatorName, 'Rizal Anggara');

  // Expired after 24 hours
  const sessExpired = await getActiveLocalSession(store, t0 + ONE_DAY_MS + 1000);
  assert.equal(sessExpired.authenticated, false);

  // Login with wrong password fails
  const badLogin = await loginLocalAuth({ password: 'wrongPassword' }, store, t0);
  assert.equal(badLogin.ok, false);

  // Login with correct password & rememberOneDay = false does NOT persist session
  const tempLogin = await loginLocalAuth(
    { password: 'adminRT04', operatorName: 'Sekretaris RT', rememberOneDay: false },
    store,
    t0
  );
  assert.equal(tempLogin.ok, true);
  assert.equal((await getActiveLocalSession(store, t0)).authenticated, false);

  // Login with rememberOneDay = true persists session until logout
  const keepLogin = await loginLocalAuth(
    { password: 'adminRT04', operatorName: 'Rizal Anggara', rememberOneDay: true },
    store,
    t0
  );
  assert.equal(keepLogin.ok, true);
  assert.equal((await getActiveLocalSession(store, t0 + 1000)).authenticated, true);
  await clearLocalSession(store);
  assert.equal((await getActiveLocalSession(store, t0 + 1000)).authenticated, false);

  // PIN verification & credential updates
  assert.equal((await verifyLocalDeletePin('123456', store)).verified, true);
  assert.equal((await verifyLocalDeletePin('000000', store)).verified, false);
  assert.equal(await verifyLocalAdminPassword('adminRT04', store), true);

  const upd = await changeLocalCredentials(
    { currentPassword: 'adminRT04', newPassword: 'baruRT2026', newPin: '654321' },
    store,
    t0 + 5000
  );
  assert.equal(upd.ok, true);
  assert.equal(await verifyLocalAdminPassword('adminRT04', store), false);
  assert.equal(await verifyLocalAdminPassword('baruRT2026', store), true);
  assert.equal((await verifyLocalDeletePin('123456', store)).verified, false);
  assert.equal((await verifyLocalDeletePin('654321', store)).verified, true);
});

test('resolveAssetPath supports root (/), portable relative (./), and GitHub Pages subpaths (/repo/)', async () => {
  const { resolveAssetPath } = await import('./assetUrl');
  assert.equal(resolveAssetPath('assets/png/icon-warga.png', '/'), '/assets/png/icon-warga.png');
  assert.equal(resolveAssetPath('/assets/png/icon-warga.png', './'), './assets/png/icon-warga.png');
  assert.equal(
    resolveAssetPath('assets/aistudio/images__3__1a08dde3.png', '/rt-digital'),
    '/rt-digital/assets/aistudio/images__3__1a08dde3.png'
  );
  assert.equal(
    resolveAssetPath('/src/assets/images/bg_civic_horizon_1795923894839.jpg', '/rt-digital/'),
    '/rt-digital/src/assets/images/bg_civic_horizon_1795923894839.jpg'
  );
});
