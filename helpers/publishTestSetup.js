const { expect } = require('@playwright/test');
const CasesPage = require('../pages/Cases');
const JobsPage = require('../pages/Jobs');
const PublishPage = require('../pages/Publish');
const { createAuthenticatedContext, ensureAuthenticated } = require('./authHelper');

/**
 * Self-contained Publish test workspace helper.
 *
 * Eliminates hidden setup dependencies (no pre-existing Case_PW_1545 required)
 * by creating a fresh Publish-enabled Case + Job in beforeAll and deleting them
 * in afterAll so test runs leave zero orphaned records behind.
 *
 * Uses event-driven / web-first waits only (zero waitForTimeout fixed sleeps).
 *
 * @param {{
 *   browser: import('@playwright/test').Browser,
 *   prefix?: string,
 *   transcriptPath?: string,
 *   navigateToPublish?: boolean,
 *   contextOptions?: import('@playwright/test').BrowserContextOptions
 * }} options
 */
async function setupPublishTestWorkspace({
    browser,
    prefix = 'PUB',
    transcriptPath,
    navigateToPublish = true,
    contextOptions = {}
}) {
    const { context, page } = await createAuthenticatedContext(browser, contextOptions);
    const casesPage = new CasesPage(page);
    const jobsPage = new JobsPage(page);
    const publishPage = new PublishPage(page);

    let apiOrigin = '';
    let authHeader = '';
    let caseId = '';
    let jobId = '';

    // Passively capture the backend API origin and Bearer token for fast API teardown
    page.on('request', req => {
        const url = req.url();
        if (!url.includes('/api/')) return;
        if (!apiOrigin) {
            try {
                apiOrigin = new URL(url).origin;
            } catch {
                // ignore malformed URL
            }
        }
        const auth = req.headers()['authorization'];
        if (auth && !authHeader) {
            authHeader = auth;
        }
    });

    const stamp = Date.now().toString();
    const caseName = `Case_${prefix}_${stamp}`;
    const jobName = `Job_${prefix}_${stamp}`;

    try {
        // 1. Authenticate and land on /cases
        await ensureAuthenticated(page, context);
        await expect(casesPage.heading).toBeVisible({ timeout: 20000 });

        // 2. Create fresh self-contained Publish-enabled Case and open it directly
        console.log(`[SETUP] Creating self-contained Case: "${caseName}"`);
        await casesPage.openCreateCaseForm();
        await casesPage.fillCaseDetails({
            name: caseName,
            description: `Automated self-contained Publish test case (${prefix}) created at ${stamp}`,
            number: `CN-${prefix}-${stamp}`,
            venue: 'State of California',
            product: /^Publish/,
            owner: 'Organization',
            matterType: 'Deposition'
        });
        await casesPage.submitCreateAndOpen();
        await page.waitForURL(/\/cases\/([a-f0-9-]+)/i, { timeout: 30000 });
        const caseMatch = page.url().match(/\/cases\/([a-f0-9-]+)/i);
        caseId = caseMatch ? caseMatch[1] : '';
        await expect(jobsPage.jobsHeading).toBeVisible({ timeout: 20000 });
        console.log(`[SETUP] Case created & opened: "${caseName}" (id=${caseId})`);

        // 3. Create fresh dynamic Job under the self-contained Case
        console.log(`[SETUP] Creating fresh Job: "${jobName}" under "${caseName}"`);
        await jobsPage.openCreateJobModal();
        await jobsPage.fillJobDetails({
            name: jobName,
            category: 'Deposition',
            clientJobRef: `REF-${prefix}-${stamp}`,
            mode: 'Remote',
            description: `Dynamic Publish test job (${prefix}) created at ${stamp}`
        });
        await jobsPage.submitCreateJob();
        await expect(jobsPage.createJobDialog).toBeHidden({ timeout: 35000 });

        // 4. Open fresh Job Details
        const newJobRow = jobsPage.rowForJob(jobName);
        await expect(newJobRow).toBeVisible({ timeout: 25000 });
        await newJobRow.locator('td').first().click();
        await page.waitForURL(/\/jobs\/([a-f0-9-]+)/i, { timeout: 20000 });
        const jobMatch = page.url().match(/\/jobs\/([a-f0-9-]+)/i);
        jobId = jobMatch ? jobMatch[1] : '';
        console.log(`[SETUP] Job Details opened: ${page.url()} (id=${jobId})`);

        // 5. Optionally enter Publish workspace immediately (publish_02–05)
        if (navigateToPublish) {
            await jobsPage.navigateToPublish(transcriptPath);
            await expect(page).toHaveURL(/.*\/publish\/.*/, { timeout: 35000 });
        }
    } catch (setupError) {
        // Ensure any partially created Case/Job is cleaned up even if setup fails
        await cleanupPublishTestWorkspace({ context, page, casesPage, apiOrigin, authHeader, caseName, caseId, jobId });
        throw setupError;
    }

    const cleanup = () => cleanupPublishTestWorkspace({
        context,
        page,
        casesPage,
        apiOrigin,
        authHeader,
        caseName,
        caseId,
        jobId
    });

    return {
        context,
        page,
        casesPage,
        jobsPage,
        publishPage,
        caseName,
        caseId,
        jobName,
        jobId,
        cleanup
    };
}

/**
 * Deletes the test Job and Case via API (with UI Case-delete fallback),
 * then closes the BrowserContext.
 */
async function cleanupPublishTestWorkspace({
    context,
    page,
    casesPage,
    apiOrigin,
    authHeader,
    caseName,
    caseId,
    jobId
}) {
    try {
        if (!page || page.isClosed()) {
            return;
        }

        const headers = authHeader ? { Authorization: authHeader } : {};
        let caseDeleted = false;

        // 1. Delete Job first via API if endpoint is supported
        if (apiOrigin && jobId && authHeader) {
            const jobDeleteRes = await page.request
                .delete(`${apiOrigin}/api/v1/jobs/${jobId}`, { headers })
                .catch(() => null);
            if (jobDeleteRes) {
                console.log(`[CLEANUP] DELETE /api/v1/jobs/${jobId} -> HTTP ${jobDeleteRes.status()}`);
            }
        }

        // 2. Delete Case via API
        if (apiOrigin && caseId && authHeader) {
            const caseDeleteRes = await page.request
                .delete(`${apiOrigin}/api/v1/cases/${caseId}`, { headers })
                .catch(() => null);
            if (caseDeleteRes) {
                console.log(`[CLEANUP] DELETE /api/v1/cases/${caseId} -> HTTP ${caseDeleteRes.status()}`);
                if (caseDeleteRes.status() >= 200 && caseDeleteRes.status() < 300) {
                    caseDeleted = true;
                }
            }
        }

        // 3. Fallback to UI Case deletion if API delete did not succeed
        if (!caseDeleted && caseName && casesPage) {
            console.log(`[CLEANUP] Falling back to UI deletion for Case "${caseName}"...`);
            await casesPage.goto();
            await casesPage.search(caseName);
            const row = casesPage.rowFor(caseName);
            if (await row.isVisible({ timeout: 5000 }).catch(() => false)) {
                const deleteBtn = row.getByRole('button', { name: 'Delete' });
                if (await deleteBtn.isVisible({ timeout: 3000 }).catch(() => false)) {
                    await deleteBtn.click();
                    const dialog = page.getByRole('alertdialog').or(page.getByRole('dialog')).first();
                    await expect(dialog).toBeVisible({ timeout: 10000 });
                    const confirmInput = dialog.locator('input').first();
                    if (await confirmInput.isVisible({ timeout: 2000 }).catch(() => false)) {
                        await confirmInput.fill(caseName);
                    }
                    await dialog.getByRole('button', { name: 'Delete', exact: true }).click();
                    await expect(dialog).toBeHidden({ timeout: 15000 });
                    caseDeleted = true;
                    console.log(`[CLEANUP] Case "${caseName}" deleted via UI.`);
                }
            } else {
                caseDeleted = true;
            }
        }

        if (caseName && !caseDeleted) {
            console.warn(`[CLEANUP] Warning: Case "${caseName}" (id=${caseId}) could not be confirmed deleted.`);
        }
    } finally {
        await context?.close().catch(() => {});
    }
}

module.exports = {
    setupPublishTestWorkspace,
    cleanupPublishTestWorkspace
};
