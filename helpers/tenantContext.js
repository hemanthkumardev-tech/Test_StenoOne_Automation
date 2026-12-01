const fs = require('fs');
const path = require('path');

const DEFAULT_BASE_URL = (process.env.BASE_URL || 'https://dev.steno.one').replace(/\/+$/, '');
const DEFAULT_API_BASE = 'https://stenoonedev.azurewebsites.net';

/**
 * Resolves a real tenant's runtime context (organization ID, organization name,
 * Bearer authorization header, API origin, and a real sample case) from an
 * existing Playwright storageState file (e.g., .auth/orgadmin.json or .auth/sync_admin.json).
 *
 * Uses web-first waits only (no fixed sleeps).
 *
 * @param {import('@playwright/test').Browser} browser
 * @param {string} storageStatePath Absolute path to .auth/*.json
 */
async function resolveTenantContext(browser, storageStatePath) {
    if (!fs.existsSync(storageStatePath)) {
        throw new Error(
            `Auth storage state not found at "${storageStatePath}". Run tests/auth.setup.js first.`
        );
    }

    const context = await browser.newContext({ storageState: storageStatePath });
    const page = await context.newPage();

    let authHeader = null;
    let apiOrigin = DEFAULT_API_BASE;

    page.on('request', req => {
        if (req.url().includes('/api/v1/')) {
            const headers = req.headers();
            if (headers['authorization'] && !authHeader) {
                authHeader = headers['authorization'];
            }
        }
    });

    try {
        // 1. Navigate to home (retry once on transient dev.steno.one / Cloudflare load hiccup)
        const myOrgBtn = page.getByRole('button', { name: 'My Organization', exact: true });
        for (let attempt = 1; attempt <= 2; attempt++) {
            const resp = await page.goto(`${DEFAULT_BASE_URL}/`, { waitUntil: 'domcontentloaded', timeout: 45000 });
            if (resp && resp.status() >= 500 && attempt < 2) continue;
            try {
                await myOrgBtn.waitFor({ state: 'visible', timeout: 20000 });
                break;
            } catch (err) {
                if (attempt === 2) throw err;
            }
        }
        await myOrgBtn.click();
        await page.waitForURL(/\/organizations\/[a-f0-9-]{36}/i, { timeout: 20000 });

        const orgMatch = page.url().match(/\/organizations\/([a-f0-9-]{36})/i);
        if (!orgMatch) {
            throw new Error(`Could not extract organization UUID from URL: ${page.url()}`);
        }
        const orgId = orgMatch[1];

        const orgHeading = page.getByRole('heading', { level: 1 }).first();
        await orgHeading.waitFor({ state: 'visible', timeout: 15000 });
        const orgName = (await orgHeading.innerText()).trim();

        // 2. Navigate to /cases to capture the Bearer token and a real Case belonging to this tenant
        const casesResponsePromise = page.waitForResponse(
            res => res.url().includes('/api/v1/cases') && res.request().method() === 'GET' && res.status() === 200,
            { timeout: 25000 }
        );
        await page.goto(`${DEFAULT_BASE_URL}/cases`, { waitUntil: 'domcontentloaded', timeout: 45000 });
        const casesResponse = await casesResponsePromise;

        apiOrigin = new URL(casesResponse.url()).origin;
        const reqHeaders = await casesResponse.request().allHeaders();
        if (reqHeaders['authorization']) {
            authHeader = reqHeaders['authorization'];
        }

        const casesBody = await casesResponse.json();
        const items = casesBody?.data?.items || casesBody?.data?.cases || casesBody?.items || [];
        const firstCase = items[0] || null;
        const sampleCase = firstCase
            ? {
                id: firstCase.id,
                name: firstCase.name,
                organizationId: firstCase.organizationId || firstCase.orgId || orgId
            }
            : null;

        return {
            orgId,
            orgName,
            apiOrigin,
            authHeader,
            sampleCase
        };
    } finally {
        await context.close();
    }
}

module.exports = {
    resolveTenantContext,
    DEFAULT_BASE_URL,
    DEFAULT_API_BASE
};
