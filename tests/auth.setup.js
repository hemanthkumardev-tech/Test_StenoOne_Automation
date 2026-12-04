const { test, expect } = require('@playwright/test');
const fs = require('fs');
const path = require('path');
const LoginPage = require('../pages/Login');

const AUTH_DIR = path.join(process.cwd(), '.auth');
const MIN_REMAINING_SECONDS = 10 * 60; // Reuse saved session only if >= 10 min left on JWT
const MAX_LOGIN_ATTEMPTS = 3;

/**
 * Checks whether an existing storageState file contains an unexpired JWT
 * with at least MIN_REMAINING_SECONDS remaining. Never logs token values.
 *
 * @param {string} storageFileName
 * @returns {boolean}
 */
function hasFreshSavedSession(storageFileName) {
    if (process.env.FORCE_AUTH_REFRESH === 'true' || process.env.CI === 'true') {
        return false;
    }

    const filePath = path.join(AUTH_DIR, storageFileName);
    if (!fs.existsSync(filePath)) {
        return false;
    }

    try {
        const raw = JSON.parse(fs.readFileSync(filePath, 'utf8'));
        const candidateValues = [];

        if (Array.isArray(raw.cookies)) {
            for (const c of raw.cookies) {
                if (typeof c?.value === 'string') candidateValues.push(c.value);
            }
        }
        if (Array.isArray(raw.origins)) {
            for (const origin of raw.origins) {
                for (const item of origin?.localStorage || []) {
                    if (typeof item?.value === 'string') candidateValues.push(item.value);
                }
            }
        }

        const nowSec = Math.floor(Date.now() / 1000);
        let earliestExp = null;

        const inspectString = (str) => {
            if (!str) return;
            // Direct JWT check (header.payload.signature)
            const jwtMatches = str.match(/eyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+/g) || [];
            for (const token of jwtMatches) {
                try {
                    const payloadPart = token.split('.')[1];
                    const padded = payloadPart.replace(/-/g, '+').replace(/_/g, '/');
                    const payload = JSON.parse(Buffer.from(padded, 'base64').toString('utf8'));
                    if (typeof payload?.exp === 'number') {
                        if (earliestExp === null || payload.exp < earliestExp) {
                            earliestExp = payload.exp;
                        }
                    }
                } catch {
                    // Ignore non-JSON segments
                }
            }
        };

        for (const val of candidateValues) {
            inspectString(val);
        }

        if (earliestExp === null) {
            return false;
        }

        const remainingSec = earliestExp - nowSec;
        return remainingSec >= MIN_REMAINING_SECONDS;
    } catch {
        return false;
    }
}

async function performLoginAndSave(browser, email, password, storageFileName) {
    if (hasFreshSavedSession(storageFileName)) {
        console.log(`[AUTH] Reusing fresh saved session for ${email} (${storageFileName}). Set FORCE_AUTH_REFRESH=true to force re-login.`);
        return;
    }

    let lastError = null;

    for (let attempt = 1; attempt <= MAX_LOGIN_ATTEMPTS; attempt++) {
        const context = await browser.newContext();
        const page = await context.newPage();
        const loginPage = new LoginPage(page);

        try {
            console.log(`[AUTH] Initiating authentication for ${email} (attempt ${attempt}/${MAX_LOGIN_ATTEMPTS})`);

            await test.step(`Login using ${storageFileName} (attempt ${attempt})`, async () => {
                await loginPage.navigateToLoginPage();

                await expect(loginPage.emailInput).toBeVisible({ timeout: 15000 });
                await expect(loginPage.passwordInput).toBeVisible({ timeout: 15000 });

                await loginPage.enterEmail(email);
                await loginPage.enterPassword(password);

                // Observe the actual backend auth POST so we distinguish 401 bad creds from 5xx/timeouts
                const authResponsePromise = page.waitForResponse(
                    res => res.request().method() === 'POST' && /\/api\/.*(login|auth|token|signin)/i.test(res.url()),
                    { timeout: 40000 }
                ).catch(() => null);

                await loginPage.clickSignIn();

                const outcome = await Promise.race([
                    page.waitForURL(url => !url.pathname.includes('/login'), { timeout: 40000 })
                        .then(() => ({ type: 'navigated' }))
                        .catch(() => null),
                    authResponsePromise.then(res => (res ? { type: 'api', res } : null)),
                    loginPage.errorMessage.waitFor({ state: 'visible', timeout: 40000 })
                        .then(() => ({ type: 'ui_error' }))
                        .catch(() => null)
                ]);

                if (outcome?.type === 'api') {
                    const status = outcome.res.status();
                    if (status === 400 || status === 401 || status === 403) {
                        const err = new Error(`Authentication rejected for ${email} with HTTP ${status}. Check credentials.`);
                        err.isAuthRejected = true;
                        throw err;
                    }
                    if (status >= 500) {
                        throw new Error(`Dev auth API returned transient HTTP ${status} for ${email}.`);
                    }
                    // API returned 2xx — now wait for the SPA to finish redirecting off /login
                    await page.waitForURL(url => !url.pathname.includes('/login'), { timeout: 25000 });
                } else if (outcome?.type === 'ui_error') {
                    const uiErrorText = (await loginPage.errorMessage.innerText().catch(() => '')).trim();
                    const err = new Error(`Login UI error for ${email}: "${uiErrorText || 'Unknown error'}"`);
                    if (/invalid|incorrect|unauthorized|wrong/i.test(uiErrorText)) {
                        err.isAuthRejected = true;
                    }
                    throw err;
                } else if (outcome?.type !== 'navigated') {
                    throw new Error(
                        `Login request timed out after 40s for ${email} (backend still spinning at ${page.url()}).`
                    );
                }

                // Wait deterministically for the authenticated shell before saving storageState
                await expect(loginPage.dashboardHeader).toBeVisible({ timeout: 20000 });
                console.log(`[AUTH] Authenticated for ${email}: url=${page.url()}`);
            });

            await test.step(`Save ${storageFileName} authentication state`, async () => {
                fs.mkdirSync(AUTH_DIR, { recursive: true });
                const targetPath = path.join(AUTH_DIR, storageFileName);
                await context.storageState({ path: targetPath });
                console.log(`[AUTH] Authentication state saved to: ${storageFileName}`);
            });

            return; // Success
        } catch (err) {
            lastError = err;
            console.warn(`[AUTH] Attempt ${attempt}/${MAX_LOGIN_ATTEMPTS} failed for ${email}: ${err.message}`);
            // Never retry genuine invalid-credential rejections
            if (err.isAuthRejected || attempt >= MAX_LOGIN_ATTEMPTS) {
                throw lastError;
            }
            // Brief backoff before retrying on transient backend cold-start/timeout
            await new Promise(resolve => setTimeout(resolve, 3000));
        } finally {
            await context.close().catch(() => {});
        }
    }
}

// Organization Admin authentication
test('authenticate organization admin and save session', async ({ browser }) => {
    test.setTimeout(150000);

    const email = (process.env.STENO_EMAIL || '').trim();
    const password = (process.env.STENO_PASSWORD || '').trim();

    if (!email || !password) {
        throw new Error('STENO_EMAIL or STENO_PASSWORD missing in .env');
    }

    await performLoginAndSave(browser, email, password, 'user.json');

    fs.mkdirSync(AUTH_DIR, { recursive: true });
    fs.copyFileSync(
        path.join(AUTH_DIR, 'user.json'),
        path.join(AUTH_DIR, 'orgadmin.json')
    );

    console.log('[AUTH] Mirrored session to orgadmin.json successfully.');
});

// SuperAdmin authentication
test('authenticate super admin and save session', async ({ browser }) => {
    test.setTimeout(150000);

    const email = (process.env.SUPERADMIN_EMAIL || '').trim();
    const password = (process.env.SUPERADMIN_PASSWORD || '').trim();

    if (email && password) {
        await performLoginAndSave(browser, email, password, 'superadmin.json');
    } else {
        console.log('[AUTH] SuperAdmin credentials not configured, skipping.');
    }
});

// Sync Admin authentication for Product Sync Generator / Publish testing
test('authenticate sync admin and save session', async ({ browser }) => {
    test.setTimeout(150000);

    const email = (process.env.SYNC_ADMIN_EMAIL || '').trim();
    const password = (process.env.SYNC_ADMIN_PASSWORD || '').trim();

    if (email && password) {
        await performLoginAndSave(browser, email, password, 'sync_admin.json');
    } else {
        console.log('[AUTH] Sync Admin credentials not configured, skipping.');
    }
});
