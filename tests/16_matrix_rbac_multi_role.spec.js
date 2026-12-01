const { test, expect } = require('@playwright/test');
const path = require('path');

const AUTH_SUPERADMIN = path.join(process.cwd(), '.auth', 'superadmin.json');
const AUTH_ORGADMIN = path.join(process.cwd(), '.auth', 'orgadmin.json');

test.describe('Module 16: Multi-Role Matrix RBAC Verification (TC081 - TC087)', () => {
    test.setTimeout(60000);

    /**
     * TC081: Cross-Tenant Organization Management
     * - SuperAdmin: sees global Organizations catalog and Create Organization action
     * - Org Admin: scoped strictly to own organization (1 organization)
     */
    test('TC081: Cross-Tenant Organization Access - SuperAdmin global discovery vs Org Admin tenant isolation', async ({ browser }) => {
        // --- 1. SuperAdmin Persona ---
        const superContext = await browser.newContext({ storageState: AUTH_SUPERADMIN });
        try {
            const superPage = await superContext.newPage();
            await superPage.goto('/', { waitUntil: 'domcontentloaded' });
            await superPage.getByRole('button', { name: 'Organizations', exact: true }).click();

            await expect(superPage).toHaveURL(/\/organizations(?:[/?#]|$)/i, { timeout: 15000 });
            await expect(superPage.getByRole('heading', { name: 'Organizations', exact: true })).toBeVisible({ timeout: 15000 });
            await expect(superPage.getByRole('button', { name: 'Create Organization', exact: true })).toBeVisible({ timeout: 15000 });
        } finally {
            await superContext.close();
        }

        // --- 2. Organization Admin Persona ---
        const orgContext = await browser.newContext({ storageState: AUTH_ORGADMIN });
        try {
            const orgPage = await orgContext.newPage();
            await orgPage.goto('/', { waitUntil: 'domcontentloaded' });

            const myOrgBtn = orgPage.getByRole('button', { name: 'My Organization', exact: true });
            await expect(myOrgBtn).toBeVisible({ timeout: 15000 });
            await myOrgBtn.click();
            await expect(orgPage).toHaveURL(/\/organizations\/[a-f0-9-]{36}$/i, { timeout: 15000 });

            // Visiting /organizations as Org Admin must stay scoped to 1 organization (own tenant only)
            await orgPage.goto('/organizations', { waitUntil: 'domcontentloaded' });
            await expect(orgPage.getByText('1 organizations', { exact: false })).toBeVisible({ timeout: 15000 });
            await expect(orgPage.locator('table tbody tr')).toHaveCount(1, { timeout: 15000 });
        } finally {
            await orgContext.close();
        }
    });

    /**
     * TC082: Global Products Navigation Boundary
     * - SuperAdmin: "Products" catalog menu is present and navigates to /products
     * - Org Admin: global "Products" menu is absent from sidebar navigation
     */
    test('TC082: Global Products Navigation - SuperAdmin catalog menu vs Org Admin sidebar boundary', async ({ browser }) => {
        // --- 1. SuperAdmin Persona ---
        const superContext = await browser.newContext({ storageState: AUTH_SUPERADMIN });
        try {
            const superPage = await superContext.newPage();
            await superPage.goto('/', { waitUntil: 'domcontentloaded' });

            const superProductsNav = superPage.getByRole('button', { name: 'Products', exact: true });
            await expect(superProductsNav).toBeVisible({ timeout: 15000 });
            await superProductsNav.click();
            await expect(superPage).toHaveURL(/\/products(?:[/?#]|$)/i, { timeout: 15000 });
        } finally {
            await superContext.close();
        }

        // --- 2. Organization Admin Persona ---
        const orgContext = await browser.newContext({ storageState: AUTH_ORGADMIN });
        try {
            const orgPage = await orgContext.newPage();
            await orgPage.goto('/', { waitUntil: 'domcontentloaded' });

            // Wait for sidebar to finish rendering before asserting absence of SuperAdmin-only item
            await expect(orgPage.getByRole('button', { name: 'My Organization', exact: true })).toBeVisible({ timeout: 15000 });
            await expect(orgPage.getByRole('button', { name: 'Products', exact: true })).toBeHidden();
        } finally {
            await orgContext.close();
        }
    });

    /**
     * TC083: Internal Platform Settings & ASR Gateway Navigation Boundary
     * - SuperAdmin: Platform Settings & ASR Gateway menus are visible
     * - Org Admin: Platform Settings & ASR Gateway menus are hidden
     */
    test('TC083: Internal Platform Features - SuperAdmin platform settings vs Org Admin client boundary', async ({ browser }) => {
        // --- 1. SuperAdmin Persona ---
        const superContext = await browser.newContext({ storageState: AUTH_SUPERADMIN });
        try {
            const superPage = await superContext.newPage();
            await superPage.goto('/', { waitUntil: 'domcontentloaded' });

            await expect(superPage.getByRole('button', { name: 'Platform Settings', exact: true })).toBeVisible({ timeout: 15000 });
            await expect(superPage.getByRole('button', { name: 'ASR Gateway', exact: true })).toBeVisible({ timeout: 15000 });
        } finally {
            await superContext.close();
        }

        // --- 2. Organization Admin Persona ---
        const orgContext = await browser.newContext({ storageState: AUTH_ORGADMIN });
        try {
            const orgPage = await orgContext.newPage();
            await orgPage.goto('/', { waitUntil: 'domcontentloaded' });

            await expect(orgPage.getByRole('button', { name: 'My Organization', exact: true })).toBeVisible({ timeout: 15000 });
            await expect(orgPage.getByRole('button', { name: 'Platform Settings', exact: true })).toBeHidden();
            await expect(orgPage.getByRole('button', { name: 'ASR Gateway', exact: true })).toBeHidden();
        } finally {
            await orgContext.close();
        }
    });

    /**
     * TC084: Tenant Management & Role Creation Scoping
     * - Org Admin maintains Create User, Invite User, and Create Role controls for own organization
     */
    test('TC084: Tenant Scoping - Org Admin maintains full management over own organization', async ({ browser }) => {
        const orgContext = await browser.newContext({ storageState: AUTH_ORGADMIN });
        try {
            const orgPage = await orgContext.newPage();
            await orgPage.goto('/', { waitUntil: 'domcontentloaded' });
            await orgPage.getByRole('button', { name: 'My Organization', exact: true }).click();
            await expect(orgPage).toHaveURL(/\/organizations\/[a-f0-9-]{36}$/i, { timeout: 15000 });

            await orgPage.getByRole('tab', { name: 'Users', exact: true }).click();
            await expect(orgPage.getByRole('button', { name: 'Create User', exact: true })).toBeVisible({ timeout: 15000 });
            await expect(orgPage.getByRole('button', { name: 'Invite User', exact: true })).toBeVisible({ timeout: 15000 });

            await orgPage.getByRole('tab', { name: 'Roles & Permissions', exact: true }).click();
            await expect(orgPage.getByRole('button', { name: 'Create Role', exact: true })).toBeVisible({ timeout: 15000 });
        } finally {
            await orgContext.close();
        }
    });

    /**
     * TC085: Case Management Boundary
     * - Org Admin has Create, Read, Update, and Delete case actions on own organization's cases
     */
    test('TC085: Case Management - Org Admin has full case operational access on own organization', async ({ browser }) => {
        const orgContext = await browser.newContext({ storageState: AUTH_ORGADMIN });
        try {
            const orgPage = await orgContext.newPage();
            await orgPage.goto('/cases', { waitUntil: 'domcontentloaded' });

            await expect(orgPage.getByRole('button', { name: /New Case|Create Case/i }).first()).toBeVisible({ timeout: 15000 });
            const table = orgPage.getByRole('table');
            await expect(table).toBeVisible({ timeout: 15000 });

            // Strictly assert at least one case row exists with Edit and Delete controls (no silent skip)
            const firstRow = table.locator('tbody tr').first();
            await expect(firstRow).toBeVisible({ timeout: 15000 });
            await expect(firstRow.getByRole('button', { name: 'Edit' })).toBeVisible();
            await expect(firstRow.getByRole('button', { name: 'Delete' })).toBeVisible();
        } finally {
            await orgContext.close();
        }
    });

    /**
     * TC086: Audit Log Access Verification
     * - Both SuperAdmin and Org Admin can access the Audit Log view
     */
    test('TC086: Audit Log Transparency - SuperAdmin and Org Admin audit accessibility', async ({ browser }) => {
        // --- 1. SuperAdmin Audit Log ---
        const superContext = await browser.newContext({ storageState: AUTH_SUPERADMIN });
        try {
            const superPage = await superContext.newPage();
            await superPage.goto('/', { waitUntil: 'domcontentloaded' });
            await superPage.getByRole('button', { name: 'Audit Log', exact: true }).click();
            await expect(superPage.getByRole('heading', { name: /Audit Log/i }).first()).toBeVisible({ timeout: 15000 });
        } finally {
            await superContext.close();
        }

        // --- 2. Org Admin Audit Log ---
        const orgContext = await browser.newContext({ storageState: AUTH_ORGADMIN });
        try {
            const orgPage = await orgContext.newPage();
            await orgPage.goto('/', { waitUntil: 'domcontentloaded' });
            await orgPage.getByRole('button', { name: 'Audit Log', exact: true }).click();
            await expect(orgPage.getByRole('heading', { name: /Audit Log/i }).first()).toBeVisible({ timeout: 15000 });
        } finally {
            await orgContext.close();
        }
    });

    /**
     * TC087: Multi-Persona Privilege Escalation Protection
     * - Org Admin navigating directly to real SuperAdmin-only routes is strictly redirected to Dashboard '/'
     */
    test('TC087: Multi-Persona Privilege Escalation - Real SuperAdmin routes redirect Org Admin to Dashboard', async ({ browser }) => {
        const orgContext = await browser.newContext({ storageState: AUTH_ORGADMIN });
        try {
            const orgPage = await orgContext.newPage();
            const superOnlyRoutes = ['/platform-settings', '/gateway'];

            for (const route of superOnlyRoutes) {
                await orgPage.goto(route, { waitUntil: 'domcontentloaded' });
                await expect(orgPage, `Org Admin must be redirected from ${route} to /`).toHaveURL(/\/$/, { timeout: 15000 });
                await expect(orgPage.getByText('Dashboard', { exact: true }).first()).toBeVisible({ timeout: 15000 });
            }
        } finally {
            await orgContext.close();
        }
    });
});
