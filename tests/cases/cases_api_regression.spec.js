const { test, expect } = require('@playwright/test');
const fs = require('fs');
const path = require('path');
const LoginPage = require('../../pages/Login');
const { resolveTenantContext } = require('../../helpers/tenantContext');
const CasesPage = require('../../pages/Cases');

test.describe.configure({ mode: 'serial' });

test.describe('Cases Module – End-to-End API Business Flow & Data Validation', () => {
    /** @type {import('@playwright/test').BrowserContext} */
    let context;
    /** @type {import('@playwright/test').Page} */
    let page;
    let casesPage;

    const baseUrl = (process.env.BASE_URL || 'https://dev.steno.one').replace(/\/+$/, '');
    let baseCasesApiUrl = '';
    let apiOrigin = baseUrl;
    let orgId = '';
    let authHeaders = {};
    const stamp = Date.now().toString();
    const testCaseName = `API_Case_${stamp}`;
    const testCaseNumber = `CN-API-${stamp}`;

    async function ensureAuthenticated() {
        const authPath = path.join(__dirname, '..', '..', '.auth', 'sync_admin.json');
        await page.goto(`${baseUrl}/cases`, { waitUntil: 'domcontentloaded', timeout: 35000 });
        await page.waitForTimeout(1500);

        if (page.url().includes('/login') || (await page.getByText('No Role Assigned').isVisible().catch(() => false))) {
            console.log('[AUTH] Session not active or has no role, logging in as sync admin...');
            const email = (process.env.SYNC_ADMIN_EMAIL || process.env.ORGANIZATIONADMIN_EMAIL || process.env.STENO_EMAIL || '').trim();
            const password = (process.env.SYNC_ADMIN_PASSWORD || process.env.ORGANIZATIONADMIN_PASSWORD || process.env.STENO_PASSWORD || '').trim();
            if (!email || !password) {
                throw new Error('SYNC_ADMIN_EMAIL (or ORGANIZATIONADMIN_EMAIL) and password missing in environment');
            }
            const loginPage = new LoginPage(page);
            await loginPage.navigateToLoginPage();
            await loginPage.login(email, password);
            await page.waitForURL(url => !url.pathname.includes('/login'), { timeout: 25000 });
            await context.storageState({ path: authPath }).catch(() => { });
            await page.goto(`${baseUrl}/cases`, { waitUntil: 'domcontentloaded', timeout: 35000 });
        }
        expect(page.url()).not.toContain('/login');
    }

    test.beforeAll(async ({ browser }) => {
        test.setTimeout(90000);

        const syncAuth = path.join(__dirname, '..', '..', '.auth', 'sync_admin.json');
        const orgAuth = path.join(__dirname, '..', '..', '.auth', 'orgadmin.json');
        const userAuth = path.join(__dirname, '..', '..', '.auth', 'user.json');
        const authState = fs.existsSync(syncAuth) ? syncAuth : (fs.existsSync(orgAuth) ? orgAuth : (fs.existsSync(userAuth) ? userAuth : undefined));

        const contextOptions = { viewport: { width: 1440, height: 900 } };
        if (authState) {
            contextOptions.storageState = authState;
        }

        context = await browser.newContext(contextOptions);
        page = await context.newPage();
        casesPage = new CasesPage(page);

        // Intercept all requests to capture authorization header and API endpoint
        page.on('request', req => {
            const url = req.url();
            const headers = req.headers();
            if (headers['authorization'] && !authHeaders['Authorization']) {
                authHeaders['Authorization'] = headers['authorization'];
                console.log('[SETUP] Captured Authorization Header from request');
            }
            if (url.includes('/api/v1/cases') && !baseCasesApiUrl) {
                baseCasesApiUrl = url;
                try {
                    const parsedUrl = new URL(url);
                    apiOrigin = parsedUrl.origin;
                    if (!orgId) orgId = parsedUrl.searchParams.get('orgId') || '';
                    console.log(`[SETUP] Captured Cases URL: ${baseCasesApiUrl}, Origin: ${apiOrigin}, OrgId: ${orgId}`);
                } catch (e) { }
            }
        });

        await ensureAuthenticated();

        // Intercept /api/v1/cases when navigating to Cases
        const casesResponsePromise = page.waitForResponse(
            response => response.url().includes('/api/v1/cases') && response.request().method() === 'GET',
            { timeout: 25000 }
        ).catch(() => null);

        await casesPage.goto();
        const casesResponse = await casesResponsePromise;

        if (casesResponse) {
            try {
                baseCasesApiUrl = casesResponse.url();
                const initialUrl = new URL(baseCasesApiUrl);
                apiOrigin = initialUrl.origin;
                if (!orgId) orgId = initialUrl.searchParams.get('orgId') || '';
                const rawHeaders = await casesResponse.request().allHeaders();
                if (rawHeaders['authorization']) authHeaders['Authorization'] = rawHeaders['authorization'];
                if (rawHeaders['cookie']) authHeaders['Cookie'] = rawHeaders['cookie'];
                console.log(`[SETUP] Cases API Status: ${casesResponse.status()}`);
                console.log(`[SETUP] Captured Cases API URL: ${baseCasesApiUrl}`);
                console.log(`[SETUP] Headers captured: Auth=${!!authHeaders['Authorization']}, Cookie=${!!authHeaders['Cookie']}`);
            } catch (err) {
                console.error('[SETUP] Error capturing headers:', err);
            }
        }
    });

    test.afterAll(async () => {
        await context?.close();
    });

    // =========================================================================
    // SECTION 1: CASES API CONTRACT & PAGINATION
    // =========================================================================

    test('CASE-API-001: GET /api/v1/cases – Verify HTTP 200 and pagination response schema', async () => {
        const targetUrl = baseCasesApiUrl ? new URL(baseCasesApiUrl) : new URL(`${apiOrigin}/api/v1/cases`);
        if (orgId) targetUrl.searchParams.set('orgId', orgId);
        targetUrl.searchParams.set('page', '1');

        const response = await page.request.get(targetUrl.toString(), { headers: authHeaders });
        console.log(`[CASE-API-001] Status: ${response.status()}`);
        if (response.status() !== 200) {
            console.log(`[CASE-API-001] Response Body: ${await response.text()}`);
        }
        expect(response.status()).toBe(200);

        const body = await response.json();
        expect(body).toHaveProperty('data');
        const data = body.data;

        expect(Array.isArray(data.items)).toBe(true);
        expect(typeof data.pageNumber).toBe('number');
        expect(typeof data.totalPages).toBe('number');
        expect(typeof data.totalCount).toBe('number');
        expect(data.items.length).toBeGreaterThan(0);
        expect(data.items.length).toBeLessThanOrEqual(data.totalCount);
    });

    // =========================================================================
    // SECTION 2: CASE CREATION VIA UI & BACKEND API REFLECTION
    // =========================================================================

    test('CASE-API-002: Create Case and verify exact data reflection in GET /api/v1/cases', async () => {
        // Create case through UI
        await casesPage.goto();
        await casesPage.openCreateCaseForm();
        await casesPage.fillCaseDetails({
            name: testCaseName,
            description: 'API Validation Test Case',
            number: testCaseNumber,
            venue: 'State of California',
            product: /^Publish/,
            owner: 'Organization',
            court: 'Superior Court of Cook County',
            matterType: 'Civil'
        });
        await casesPage.submitCreate();
        await expect(casesPage.createDialog).toBeHidden({ timeout: 15000 });

        // Query the API directly using search parameter
        const searchUrl = new URL(`${apiOrigin}/api/v1/cases`);
        if (orgId) searchUrl.searchParams.set('orgId', orgId);
        searchUrl.searchParams.set('search', testCaseName);

        const searchResponse = await page.request.get(searchUrl.toString(), { headers: authHeaders });
        expect(searchResponse.status()).toBe(200);

        const body = await searchResponse.json();
        const items = body.data?.items || [];
        const matchingCase = items.find(c => c.name === testCaseName || c.caseNumber === testCaseNumber);

        expect(matchingCase, `Expected case ${testCaseName} in API search results`).toBeTruthy();
        expect(matchingCase.name).toBe(testCaseName);
        expect(matchingCase.caseNumber).toBe(testCaseNumber);
        expect(matchingCase.description).toBe('API Validation Test Case');
        expect(matchingCase.status).toBe('Active');
    });

    // =========================================================================
    // SECTION 3: SCHEMA & FIELD INTEGRITY VALIDATION
    // =========================================================================

    test('CASE-API-003: Comprehensive field schema & type integrity validation', async () => {
        const url = new URL(`${apiOrigin}/api/v1/cases`);
        if (orgId) url.searchParams.set('orgId', orgId);
        url.searchParams.set('search', testCaseName);

        const response = await page.request.get(url.toString(), { headers: authHeaders });
        expect(response.status()).toBe(200);

        const body = await response.json();
        const matchingCase = (body.data?.items || []).find(c => c.name === testCaseName);
        expect(matchingCase).toBeTruthy();

        // Required fields validation
        const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
        expect(matchingCase.id).toMatch(uuidRegex);
        expect(matchingCase.orgId).toMatch(uuidRegex);
        expect(matchingCase.productInstanceId).toMatch(uuidRegex);

        expect(typeof matchingCase.name).toBe('string');
        expect(matchingCase.name.length).toBeGreaterThan(0);

        expect(['Active', 'Closed', 'Archived']).toContain(matchingCase.status);

        expect(typeof matchingCase.createdAt).toBe('string');
        expect(Number.isNaN(Date.parse(matchingCase.createdAt))).toBe(false);

        expect(Number.isInteger(matchingCase.jobCount)).toBe(true);
        expect(matchingCase.jobCount).toBeGreaterThanOrEqual(0);

        // Optional fields validation (must be string or null)
        const optionalFields = ['subOrgId', 'deptId', 'venueLocation', 'matterType', 'client', 'hearingDate', 'assignedTo'];
        for (const field of optionalFields) {
            const val = matchingCase[field];
            expect(val === null || val === undefined || typeof val === 'string', `${field} must be a string, null or undefined`).toBe(true);
        }
    });

    // =========================================================================
    // SECTION 4: QUERY PARAMETER FILTERING CONTRACT
    // =========================================================================

    test('CASE-API-004: GET /api/v1/cases?status=Active – Verify status query filtering', async () => {
        const url = new URL(`${apiOrigin}/api/v1/cases`);
        if (orgId) url.searchParams.set('orgId', orgId);
        url.searchParams.set('status', 'Active');
        url.searchParams.set('limit', '10');

        const response = await page.request.get(url.toString(), { headers: authHeaders });
        expect(response.status()).toBe(200);

        const body = await response.json();
        const items = body.data?.items || [];
        for (const item of items) {
            expect(item.status).toBe('Active');
        }
    });

    // =========================================================================
    // SECTION 5: SECURITY, AUTHENTICATION & BOUNDARY NEGATIVE SCENARIOS
    // =========================================================================

    test('CASE-API-005: Security – Unauthenticated API request is rejected with 401', async ({ playwright }) => {
        const unauthContext = await playwright.request.newContext({
            storageState: { cookies: [], origins: [] }
        });

        const unauthUrl = `${apiOrigin}/api/v1/cases`;
        const response = await unauthContext.get(unauthUrl);
        expect([401, 403]).toContain(response.status());
        await unauthContext.dispose();
    });

    test('CASE-API-006: Boundary – Non-existent Case ID query returns safe response', async () => {
        const nonExistentId = '00000000-0000-0000-0000-000000000000';
        const url = `${apiOrigin}/api/v1/cases/${nonExistentId}`;

        const response = await page.request.get(url, { headers: authHeaders });
        // Depending on backend, returns 404 Not Found, 403 Forbidden (tenant boundary), or empty payload
        expect([404, 403, 400, 200]).toContain(response.status());
        if (response.status() === 200) {
            const body = await response.json();
            expect(body.data === null || body.data === undefined || Object.keys(body.data).length === 0).toBe(true);
        }
    });

    test('CASE-API-007: Security – Horizontal IDOR foreign tenant isolation (real second org)', async ({ browser }) => {
        // Resolve the real second organization (orgadmin / TestOrgDemo) instead of a placeholder UUID
        const foreignAuthPath = path.join(__dirname, '..', '..', '.auth', 'orgadmin.json');
        const foreignTenant = await resolveTenantContext(browser, foreignAuthPath);
        expect(foreignTenant.orgId, 'Foreign tenant must be a distinct real organization').not.toBe(orgId);

        const url = new URL(`${apiOrigin}/api/v1/cases`);
        url.searchParams.set('orgId', foreignTenant.orgId);

        const response = await page.request.get(url.toString(), { headers: authHeaders });
        expect(response.status()).toBe(403);
        const body = await response.json();
        expect(body.data).toBeNull();
        expect(body.errors).toContain('Insufficient permissions.');
    });

    // =========================================================================
    // SECTION 6: COMPLIANCE & AUDIT LOG EVENT VERIFICATION
    // =========================================================================

    test('CASE-API-008: Compliance – Verify Case creation emits audit log record', async () => {
        const auditUrl = new URL(`${apiOrigin}/api/v1/admin/audit-log`);
        if (orgId) auditUrl.searchParams.set('orgId', orgId);

        let matchingRecord = null;
        for (let attempt = 0; attempt < 3; attempt++) {
            const response = await page.request.get(auditUrl.toString(), { headers: authHeaders });
            if (response.status() === 200) {
                const body = await response.json();
                const items = body.data?.items || [];
                matchingRecord = items.find(item =>
                    JSON.stringify(item).includes(testCaseName) &&
                    item.resource === 'Case' &&
                    item.action === 'Created'
                );
                if (matchingRecord) break;
            }
            await page.waitForTimeout(1500);
        }

        expect(matchingRecord, 'Audit log must record Case Created event').toBeTruthy();
        expect(matchingRecord.resource).toBe('Case');
        expect(matchingRecord.action).toBe('Created');
    });

    // =========================================================================
    // CLEANUP
    // =========================================================================

    test('CASE-API-009: Cleanup – Delete created test case', async () => {
        await casesPage.goto();
        await casesPage.search(testCaseName);
        const row = casesPage.caseRows.filter({ hasText: testCaseName }).first();

        if (await row.isVisible().catch(() => false)) {
            const deleteBtn = row.getByRole('button', { name: 'Delete' });
            if (await deleteBtn.isVisible().catch(() => false)) {
                await deleteBtn.click();
                const dialog = page.getByRole('alertdialog');
                await expect(dialog).toBeVisible();
                await dialog.locator('input').fill(testCaseName);
                await dialog.getByRole('button', { name: 'Delete', exact: true }).click();
                await expect(dialog).toBeHidden({ timeout: 10000 });
            }
        }
    });
});
