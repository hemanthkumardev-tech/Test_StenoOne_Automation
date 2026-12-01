const { test, expect } = require('@playwright/test');
const path = require('path');
const DashboardPage = require('../pages/Dashboard');
const OrganizationsPage = require('../pages/Organizations');
const { resolveTenantContext } = require('../helpers/tenantContext');

const AUTH_TENANT_A = path.join(process.cwd(), '.auth', 'orgadmin.json');
const AUTH_TENANT_B = path.join(process.cwd(), '.auth', 'sync_admin.json');

test.describe('Module 15: RBAC & Security Access Control (TC073 - TC080)', () => {
    test.setTimeout(60000);

    let tenantA;
    let tenantB;
    let dashboardPage;
    let orgsPage;

    test.beforeAll(async ({ browser }) => {
        test.setTimeout(90000);
        // Resolve two real, distinct organizations from their authenticated sessions
        tenantA = await resolveTenantContext(browser, AUTH_TENANT_A);
        tenantB = await resolveTenantContext(browser, AUTH_TENANT_B);

        expect(tenantA.orgId).toMatch(/^[a-f0-9-]{36}$/i);
        expect(tenantB.orgId).toMatch(/^[a-f0-9-]{36}$/i);
        expect(tenantB.orgId, 'Cross-tenant tests require two distinct real organizations').not.toBe(tenantA.orgId);
        expect(tenantA.authHeader, 'Tenant A Bearer token must be captured for authenticated API tests').toMatch(/^Bearer /i);
        expect(tenantB.authHeader, 'Tenant B Bearer token must be captured for verification').toMatch(/^Bearer /i);
        expect(tenantB.sampleCase?.id, 'Tenant B must have at least one real case to test cross-tenant isolation').toBeTruthy();

        console.log(`[RBAC SETUP] Tenant A: ${tenantA.orgName} (${tenantA.orgId})`);
        console.log(`[RBAC SETUP] Tenant B: ${tenantB.orgName} (${tenantB.orgId}), sampleCase=${tenantB.sampleCase.id}`);
    });

    test.beforeEach(async ({ page }) => {
        dashboardPage = new DashboardPage(page);
        orgsPage = new OrganizationsPage(page);
    });

    /**
     * ATTACK SURFACE 1: Horizontal IDOR & Cross-Tenant Data Isolation (Real Two-Tenant Verification)
     */

    // TC073: Direct URL tampering to a real foreign organization redirects strictly back to own organization
    test('TC073: Horizontal IDOR - Navigating to real foreign organization URL redirects to own organization', async ({ page }) => {
        await dashboardPage.navigateToDashboard();
        await dashboardPage.clickOrganizations();
        await expect(page).toHaveURL(new RegExp(`/organizations/${tenantA.orgId}$`, 'i'), { timeout: 15000 });

        // Attempt direct navigation to Tenant B's real organization URL
        await page.goto(`/organizations/${tenantB.orgId}`, { waitUntil: 'domcontentloaded' });

        // Strict single outcome: app must redirect back to Tenant A's own organization URL
        await expect(page).toHaveURL(new RegExp(`/organizations/${tenantA.orgId}$`, 'i'), { timeout: 15000 });
        await expect(page.getByRole('heading', { name: tenantA.orgName, level: 1 })).toBeVisible({ timeout: 15000 });

        // Confirm zero leakage of Tenant B's organization name in page content
        await expect(page.locator('main').last()).not.toContainText(tenantB.orgName);
    });

    // TC074: Authenticated cross-tenant Cases API & Case Details UI return strict 403 Forbidden
    test('TC074: Horizontal IDOR - Cross-tenant Cases API and Case Details UI return 403 Forbidden', async ({ page }) => {
        const tenantAHeaders = { Authorization: tenantA.authHeader };

        // Step 1: Prove Tenant A's Bearer token is genuinely valid on its own organization (200 OK)
        const ownCasesRes = await page.request.get(`${tenantA.apiOrigin}/api/v1/cases`, {
            headers: tenantAHeaders,
            params: { orgId: tenantA.orgId, page: 1, limit: 5 }
        });
        expect(ownCasesRes.status(), 'Sanity check: Tenant A must be authorized to read its own cases').toBe(200);

        // Step 2: Query Tenant B's real cases list using Tenant A's valid Bearer token -> strict 403
        const foreignListRes = await page.request.get(`${tenantA.apiOrigin}/api/v1/cases`, {
            headers: tenantAHeaders,
            params: { orgId: tenantB.orgId, page: 1, limit: 10 }
        });
        expect(foreignListRes.status()).toBe(403);
        const foreignListBody = await foreignListRes.json();
        expect(foreignListBody.data).toBeNull();
        expect(foreignListBody.errors).toContain('Insufficient permissions.');

        // Step 3: Query Tenant B's real Case ID directly via API -> strict 403
        const foreignCaseRes = await page.request.get(`${tenantA.apiOrigin}/api/v1/cases/${tenantB.sampleCase.id}`, {
            headers: tenantAHeaders
        });
        expect(foreignCaseRes.status()).toBe(403);
        const foreignCaseBody = await foreignCaseRes.json();
        expect(foreignCaseBody.data).toBeNull();
        expect(foreignCaseBody.errors).toContain('Insufficient permissions.');

        // Step 4: Navigate Tenant A's browser directly to Tenant B's real Case Details URL -> 403 + Access Denied UI
        const apiDenyPromise = page.waitForResponse(
            res => res.url().includes(`/api/v1/cases/${tenantB.sampleCase.id}`) && res.request().method() === 'GET',
            { timeout: 15000 }
        );
        await page.goto(`/cases/${tenantB.sampleCase.id}`, { waitUntil: 'domcontentloaded' });
        const apiDenyRes = await apiDenyPromise;
        expect(apiDenyRes.status()).toBe(403);

        await expect(page.getByText('Access Denied', { exact: true })).toBeVisible({ timeout: 15000 });
        await expect(page.getByText('You can only view cases assigned to you.', { exact: true })).toBeVisible();
        await expect(page.locator('main').last()).not.toContainText(tenantB.sampleCase.name);
    });

    /**
     * ATTACK SURFACE 2: Vertical Privilege Escalation & Role-Permission Enforcement
     */

    // TC075: Direct navigation by Org Admin to real SuperAdmin-only routes redirects strictly to Dashboard
    test('TC075: Privilege Escalation - Org Admin navigating directly to real SuperAdmin routes redirects to Dashboard', async ({ page }) => {
        const superAdminOnlyRoutes = [
            '/platform-settings',
            '/gateway'
        ];

        for (const route of superAdminOnlyRoutes) {
            await page.goto(route, { waitUntil: 'domcontentloaded' });

            // Strict single outcome: route guard must redirect Org Admin back to Dashboard root '/'
            await expect(page, `Org Admin must be redirected from SuperAdmin route ${route} to /`).toHaveURL(/\/$/, { timeout: 15000 });
            await expect(dashboardPage.dashboardHeading).toBeVisible({ timeout: 15000 });
        }
    });

    // TC076: Organization Roles & Permissions table displays all 5 standard system roles and Create Role modal works
    test('TC076: RBAC UI Verification - System roles are rendered and Create Role modal opens and closes cleanly', async ({ page }) => {
        await dashboardPage.navigateToDashboard();
        await dashboardPage.clickOrganizations();
        await expect(page).toHaveURL(new RegExp(`/organizations/${tenantA.orgId}$`, 'i'), { timeout: 15000 });

        await orgsPage.openRolesAndPermissions();
        const rolesTable = page.locator('table tbody');
        await expect(rolesTable).toBeVisible({ timeout: 15000 });
        await expect(page.getByText(/Loading roles/i)).toBeHidden({ timeout: 15000 });

        const expectedRoles = ['Admin', 'Manager', 'Member', 'Reporter', 'Billing Admin'];
        for (const role of expectedRoles) {
            const roleButton = rolesTable.getByRole('button', { name: new RegExp(`^${tenantA.orgName}\\s+${role}$`, 'i') }).first();
            await expect(roleButton).toBeVisible({ timeout: 15000 });
        }

        await orgsPage.openCreateRoleModal();
        await expect(orgsPage.dialog.getByText(/Create Role/i).first()).toBeVisible();
        await orgsPage.inputRoleName.fill('Security Auditor');
        await expect(orgsPage.inputRoleName).toHaveValue('Security Auditor');

        await orgsPage.dialog.getByRole('button', { name: /Close|Cancel/i }).first().click();
        await expect(orgsPage.dialog).toBeHidden({ timeout: 10000 });
    });

    // TC077: Audit Log API strictly rejects unauthenticated requests with HTTP 401
    test('TC077: Authentication Enforcement - Audit Log API strictly rejects unauthenticated requests with 401', async ({ page, playwright }) => {
        await page.goto('/', { waitUntil: 'domcontentloaded' });
        await dashboardPage.clickAuditLog();

        const auditHeading = page.getByRole('heading', { name: /Audit Log/i }).first();
        await expect(auditHeading).toBeVisible({ timeout: 15000 });

        const unauthContext = await playwright.request.newContext({
            storageState: { cookies: [], origins: [] }
        });
        try {
            const auditResponse = await unauthContext.get(`${tenantA.apiOrigin}/api/v1/admin/audit-log`);
            expect(auditResponse.status()).toBe(401);
        } finally {
            await unauthContext.dispose();
        }
    });

    // TC078: Unauthenticated DELETE on a real Case ID strictly returns HTTP 401 and preserves the case
    test('TC078: Functional Access Control - Unauthenticated Case deletion on real Case ID returns strict 401', async ({ playwright }) => {
        const unauthContext = await playwright.request.newContext({
            storageState: { cookies: [], origins: [] }
        });
        try {
            const deleteResponse = await unauthContext.delete(
                `${tenantA.apiOrigin}/api/v1/cases/${tenantB.sampleCase.id}`
            );
            // Strict single outcome: must reject at authentication layer (401), never 404/405/200
            expect(deleteResponse.status()).toBe(401);
        } finally {
            await unauthContext.dispose();
        }

        // Confirm the targeted case still exists for its rightful owner (Tenant B) using Tenant B's own context
        const ownerContext = await playwright.request.newContext({
            storageState: AUTH_TENANT_B
        });
        try {
            const verifyOwnerRes = await ownerContext.get(
                `${tenantB.apiOrigin}/api/v1/cases/${tenantB.sampleCase.id}`,
                { headers: { Authorization: tenantB.authHeader } }
            );
            expect(verifyOwnerRes.status()).toBe(200);
        } finally {
            await ownerContext.dispose();
        }
    });

    /**
     * ATTACK SURFACE 3: Token Tampering & Unauthenticated Access Protection
     */

    // TC079: Forged authorization cookie is strictly rejected with HTTP 401
    test('TC079: Session Invalidation - Tampered authorization token is strictly rejected with 401', async ({ playwright }) => {
        const tamperedContext = await playwright.request.newContext({
            storageState: {
                cookies: [{
                    name: 'stenoone_auth',
                    value: 'tampered.invalid.jwt.token',
                    domain: new URL(tenantA.apiOrigin).hostname,
                    path: '/',
                    expires: 1893456000,
                    httpOnly: true,
                    secure: true,
                    sameSite: 'None'
                }],
                origins: []
            }
        });
        try {
            const res = await tamperedContext.get(`${tenantA.apiOrigin}/api/v1/cases`);
            expect(res.status()).toBe(401);
        } finally {
            await tamperedContext.dispose();
        }
    });

    // TC080: Unauthenticated browser session visiting protected route redirects strictly to /login with login form
    test('TC080: Unauthenticated Access Guard - Missing session redirects to /login and renders login form', async ({ browser }) => {
        const unauthBrowserContext = await browser.newContext({
            storageState: { cookies: [], origins: [] }
        });
        const unauthPage = await unauthBrowserContext.newPage();

        try {
            await unauthPage.goto('/', { waitUntil: 'domcontentloaded' });

            // Strict single outcome: must redirect to /login and display functional email input + Sign In button
            await expect(unauthPage).toHaveURL(/\/login(?:[/?#]|$)/i, { timeout: 15000 });
            await expect(unauthPage.locator('input[type="email"], input[name="email"]').first()).toBeVisible({ timeout: 10000 });
            await expect(unauthPage.getByRole('button', { name: /Sign In|Log in/i }).first()).toBeVisible({ timeout: 10000 });
        } finally {
            await unauthBrowserContext.close();
        }
    });
});
