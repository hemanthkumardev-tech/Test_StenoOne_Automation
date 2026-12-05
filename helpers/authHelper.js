const fs = require('fs');
const path = require('path');
const { expect } = require('@playwright/test');
const LoginPage = require('../pages/Login');

const DEFAULT_BASE_URL = (process.env.BASE_URL || 'https://dev.steno.one').replace(/\/+$/, '');
const AUTH_DIR = path.join(process.cwd(), '.auth');
const SYNC_ADMIN_AUTH_PATH = path.join(AUTH_DIR, 'sync_admin.json');

/**
 * Resolves the saved storageState file path for the sync admin persona
 * (optionally falling back to orgadmin.json / user.json if configured).
 *
 * @param {{ authFile?: string, allowFallback?: boolean }} [options]
 * @returns {string | undefined}
 */
function resolveAuthStatePath({ authFile = 'sync_admin.json', allowFallback = false } = {}) {
    const primary = path.join(AUTH_DIR, authFile);
    if (fs.existsSync(primary)) {
        return primary;
    }
    if (allowFallback) {
        for (const fallback of ['orgadmin.json', 'user.json']) {
            const candidate = path.join(AUTH_DIR, fallback);
            if (fs.existsSync(candidate)) {
                return candidate;
            }
        }
    }
    return undefined;
}

/**
 * Creates a Playwright BrowserContext preloaded with saved sync_admin storageState (if present).
 *
 * @param {import('@playwright/test').Browser} browser
 * @param {import('@playwright/test').BrowserContextOptions & { authFile?: string, allowFallback?: boolean }} [options]
 */
async function createAuthenticatedContext(browser, options = {}) {
    const { authFile = 'sync_admin.json', allowFallback = false, ...contextOptions } = options;
    const storageStatePath = resolveAuthStatePath({ authFile, allowFallback });
    if (storageStatePath) {
        contextOptions.storageState = storageStatePath;
    }
    const context = await browser.newContext(contextOptions);
    const page = await context.newPage();
    return { context, page, authPath: path.join(AUTH_DIR, authFile) };
}

/**
 * Ensures the given page has an active authenticated session on the target URL.
 * If redirected to /login (or lacking a role), performs login via LoginPage,
 * saves the refreshed storageState back to disk, and returns to targetUrl.
 *
 * Uses event-driven waits only (zero waitForTimeout fixed sleeps).
 *
 * @param {import('@playwright/test').Page} page
 * @param {import('@playwright/test').BrowserContext} context
 * @param {{
 *   targetUrl?: string,
 *   authPath?: string,
 *   role?: 'sync_admin' | 'orgadmin' | 'superadmin',
 *   allowOrgAdminFallback?: boolean,
 *   allowStenoFallback?: boolean
 * }} [options]
 */
async function ensureAuthenticated(page, context, options = {}) {
    const {
        targetUrl = `${DEFAULT_BASE_URL}/cases`,
        authPath = SYNC_ADMIN_AUTH_PATH,
        role = 'sync_admin',
        allowOrgAdminFallback = false,
        allowStenoFallback = true
    } = options;

    // Track the first backend API response so expired JWTs that return 401 after
    // briefly rendering the SPA shell are caught deterministically (no fixed sleeps).
    const firstApiResponsePromise = page.waitForResponse(
        res => res.url().includes('/api/'),
        { timeout: 15000 }
    ).catch(() => null);

    await page.goto(targetUrl, { waitUntil: 'domcontentloaded', timeout: 45000 });

    // Wait until the SPA either renders the login form, a role error, or settles its initial API check
    const loginEmailInput = page.locator('input[type="email"], input[name="email"]').first();
    const appShellMarker = page.getByRole('button', { name: /Logout/i })
        .or(page.getByRole('heading', { name: /^(Cases|Dashboard|Jobs|Organizations|My Products|Audit Log)/i }))
        .first();
    const noRoleBanner = page.getByText('No Role Assigned').first();

    const initialOutcome = await Promise.race([
        loginEmailInput.waitFor({ state: 'visible', timeout: 20000 }).then(() => ({ type: 'login' })).catch(() => null),
        noRoleBanner.waitFor({ state: 'visible', timeout: 20000 }).then(() => ({ type: 'no_role' })).catch(() => null),
        firstApiResponsePromise.then(res => (res ? { type: 'api', status: res.status() } : null))
    ]);

    let apiUnauthorized = initialOutcome?.type === 'api' && initialOutcome.status === 401;
    if (!apiUnauthorized && initialOutcome?.type !== 'login' && initialOutcome?.type !== 'no_role') {
        // Wait for either the authenticated app shell or a late redirect to /login
        await Promise.race([
            appShellMarker.waitFor({ state: 'visible', timeout: 15000 }).catch(() => null),
            loginEmailInput.waitFor({ state: 'visible', timeout: 15000 }).catch(() => null)
        ]);
        const settledApi = await firstApiResponsePromise;
        if (settledApi && settledApi.status() === 401) {
            apiUnauthorized = true;
        }
    }

    const onLoginPage = page.url().includes('/login') || (await loginEmailInput.isVisible().catch(() => false));
    const hasNoRole = await noRoleBanner.isVisible().catch(() => false);

    if (onLoginPage || hasNoRole || apiUnauthorized) {
        console.log(`[AUTH] Session expired or missing role, logging in as ${role}...`);
        let email = '';
        let password = '';
        if (role === 'orgadmin') {
            email = (process.env.STENO_EMAIL || process.env.ORGANIZATIONADMIN_EMAIL || '').trim();
            password = (process.env.STENO_PASSWORD || process.env.ORGANIZATIONADMIN_PASSWORD || '').trim();
        } else if (role === 'superadmin') {
            email = (process.env.SUPERADMIN_EMAIL || '').trim();
            password = (process.env.SUPERADMIN_PASSWORD || '').trim();
        } else {
            email = (
                process.env.SYNC_ADMIN_EMAIL ||
                (allowOrgAdminFallback ? process.env.ORGANIZATIONADMIN_EMAIL : '') ||
                (allowStenoFallback ? process.env.STENO_EMAIL : '') ||
                ''
            ).trim();
            password = (
                process.env.SYNC_ADMIN_PASSWORD ||
                (allowOrgAdminFallback ? process.env.ORGANIZATIONADMIN_PASSWORD : '') ||
                (allowStenoFallback ? process.env.STENO_PASSWORD : '') ||
                ''
            ).trim();
        }

        if (!email || !password) {
            throw new Error(
                `Credentials for role "${role}" are missing in environment variables`
            );
        }

        const loginPage = new LoginPage(page);
        await loginPage.navigateToLoginPage();
        await loginPage.login(email, password);
        await page.waitForURL(url => !url.pathname.includes('/login'), { timeout: 30000 });

        fs.mkdirSync(path.dirname(authPath), { recursive: true });
        await context.storageState({ path: authPath });

        if (page.url().replace(/\/+$/, '') !== targetUrl.replace(/\/+$/, '')) {
            await page.goto(targetUrl, { waitUntil: 'domcontentloaded', timeout: 45000 });
        }
        await appShellMarker.waitFor({ state: 'visible', timeout: 20000 });
    }

    expect(page.url()).not.toContain('/login');
}

module.exports = {
    DEFAULT_BASE_URL,
    AUTH_DIR,
    SYNC_ADMIN_AUTH_PATH,
    resolveAuthStatePath,
    createAuthenticatedContext,
    ensureAuthenticated
};
