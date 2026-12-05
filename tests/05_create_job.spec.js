const { test, expect } = require('@playwright/test');
const CasesPage = require('../pages/Cases');
const JobsPage = require('../pages/Jobs');
const { createAuthenticatedContext, ensureAuthenticated } = require('../helpers/authHelper');
const { cleanupPublishTestWorkspace } = require('../helpers/publishTestSetup');

// All tests share one logged-in context and run sequentially; stop cascade if setup/create fails.
test.describe.configure({ mode: 'serial' });

test.describe('Module 5: Create Job – Pure E2E Flow', () => {
    /** @type {import('@playwright/test').BrowserContext} */
    let context;
    /** @type {import('@playwright/test').Page} */
    let page;
    let casesPage;
    let jobsPage;

    const stamp = process.env.TEST_RUN_ID || Date.now().toString();
    const caseName = `JobCase_${stamp}`;
    const caseNumber = `CN-JOB-${stamp}`;
    const jobName = `Job_${stamp}`;
    const jobRef = `REF-${stamp}`;

    let apiOrigin = '';
    let authHeader = '';
    let caseId = '';
    let jobId = '';

    test.beforeAll(async ({ browser }) => {
        test.setTimeout(120000);
        let authPath;
        ({ context, page, authPath } = await createAuthenticatedContext(browser, {
            authFile: 'user.json',
            allowFallback: true
        }));
        casesPage = new CasesPage(page);
        jobsPage = new JobsPage(page);

        // Passively capture API origin and Bearer token for reliable afterAll teardown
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

        // Reuse saved authenticated session on /cases (avoid redundant double navigation)
        await ensureAuthenticated(page, context, {
            role: 'orgadmin',
            authPath
        });
        await expect(casesPage.heading).toBeVisible({ timeout: 20000 });

        // Create a dedicated case for job testing
        await casesPage.openCreateCaseForm();
        await casesPage.fillCaseDetails({
            name: caseName,
            description: 'Dedicated case for Create Job suite validation',
            number: caseNumber,
            venue: 'State of California',
            product: /^Publish/
        });
        await casesPage.submitCreateAndOpen();
        await expect(casesPage.createDialog).toBeHidden();

        // Ensure we are on the Case Details page and capture caseId for cleanup
        await expect(page).toHaveURL(/\/cases\/([a-f0-9-]+)/i, { timeout: 15000 });
        const caseMatch = page.url().match(/\/cases\/([a-f0-9-]+)/i);
        caseId = caseMatch ? caseMatch[1] : '';
        await expect(page.getByText(caseName).first()).toBeVisible({ timeout: 10000 });
    });

    test.afterAll(async () => {
        test.setTimeout(60000);
        await cleanupPublishTestWorkspace({
            context,
            page,
            casesPage,
            apiOrigin,
            authHeader,
            caseName,
            caseId,
            jobId
        });
    });

    test('TC045: Verify Jobs section in Case Details view', async () => {
        await expect(jobsPage.jobsHeading).toBeVisible();
        await expect(jobsPage.searchJobsInput).toBeVisible();
        await expect(jobsPage.newJobButton).toBeVisible();
        await expect(jobsPage.jobsTable).toBeVisible();

        await expect(jobsPage.jobsTable.getByRole('columnheader', { name: 'Name', exact: true })).toBeVisible();
        await expect(jobsPage.jobsTable.getByRole('columnheader', { name: 'Ref', exact: true })).toBeVisible();
        await expect(jobsPage.jobsTable.getByRole('columnheader', { name: 'Category', exact: true })).toBeVisible();
        await expect(jobsPage.jobsTable.getByRole('columnheader', { name: 'Status', exact: true })).toBeVisible();
        await expect(jobsPage.jobsTable.getByRole('columnheader', { name: 'Artifacts', exact: true })).toBeVisible();
        await expect(jobsPage.jobsTable.getByRole('columnheader', { name: 'Created', exact: true })).toBeVisible();
    });

    test('TC052: Open Create Job once, validate options & fields inline, and submit full Job', async () => {
        await jobsPage.openCreateJobModal();
        await expect(jobsPage.createJobDialog).toBeVisible();
        await expect(jobsPage.createJobSubmitButton).toBeDisabled();

        // Check placeholders and initial dropdown labels inline
        await expect(jobsPage.jobNameInput).toHaveAttribute('placeholder', 'e.g., Smith Deposition — Volume 1');
        await expect(jobsPage.categorySelect).toContainText('Select category');
        await expect(jobsPage.clientJobRefInput).toHaveAttribute('placeholder', 'e.g., CAPTURE-J-0091');
        await expect(jobsPage.modeSelect).toContainText('Select mode');
        await expect(jobsPage.witnessNameInput).toHaveAttribute('placeholder', 'e.g., Jane Doe');

        // Verify all Category options inline and select Deposition
        await jobsPage.categorySelect.click();
        const listbox = page.locator('[role="listbox"]');
        await expect(listbox).toBeVisible();
        for (const cat of ['Deposition', 'Examination', 'Public Hearing', 'Trial', 'Other']) {
            await expect(page.getByRole('option', { name: cat, exact: true })).toBeVisible();
        }
        await page.getByRole('option', { name: 'Deposition', exact: true }).click();
        await expect(listbox).toBeHidden();
        await expect(jobsPage.categorySelect).toContainText('Deposition');

        // Verify all Mode options inline and select Remote
        await jobsPage.modeSelect.click();
        await expect(listbox).toBeVisible();
        for (const modeOpt of ['In Person', 'Remote', 'Hybrid']) {
            await expect(page.getByRole('option', { name: modeOpt, exact: true })).toBeVisible();
        }
        await page.getByRole('option', { name: 'Remote', exact: true }).click();
        await expect(listbox).toBeHidden();
        await expect(jobsPage.modeSelect).toContainText('Remote');

        // Expand Details (optional) and verify expanded controls inline
        await jobsPage.expandDetails();
        await expect(jobsPage.locationInput).toHaveAttribute('placeholder', 'Address or meeting link');
        await expect(jobsPage.assignedReporterSelect).toBeVisible();
        await expect(jobsPage.durationInput).toBeVisible();
        await expect(jobsPage.notesInput).toBeVisible();

        // Fill all remaining required & optional fields and submit once
        await jobsPage.fillJobDetails({
            name: jobName,
            clientJobRef: jobRef,
            description: 'Comprehensive automated deposition job test',
            scheduledDateTime: '2026-12-15T10:00',
            witnessName: 'Dr. Jane Smith',
            location: 'https://zoom.us/j/987654321',
            duration: 120,
            notes: 'Deposition conducted via remote video conference.'
        });

        await expect(jobsPage.createJobSubmitButton).toBeEnabled();
        await jobsPage.submitCreateJob();
        await expect(jobsPage.createJobDialog).toBeHidden();

        // Verify the newly created job row appears in the Jobs table
        const jobRow = jobsPage.rowForJob(jobName);
        await expect(jobRow).toBeVisible({ timeout: 10000 });
        await expect(jobRow).toContainText('Draft');
    });

    test('TC053: Search for created job in Jobs section', async () => {
        await jobsPage.searchJobs(jobName);
        const jobRow = jobsPage.rowForJob(jobName);
        await expect(jobRow).toBeVisible();

        await jobsPage.searchJobs(`non_existent_job_${stamp}`);
        await expect(jobsPage.noDataMessage).toBeVisible();

        await jobsPage.clearSearch();
        await expect(jobRow).toBeVisible();
    });

    test('TC054-TC057: Open Job Details, verify sections, and assign reporter end-to-end', async () => {
        await jobsPage.openJobFromTable(jobName);
        await expect(page).toHaveURL(/\/jobs\/([a-f0-9-]+)/i, { timeout: 15000 });
        const jobMatch = page.url().match(/\/jobs\/([a-f0-9-]+)/i);
        jobId = jobMatch ? jobMatch[1] : '';

        // Verify Job Details controls and Artifacts section
        await expect(jobsPage.assignedReporterHeading).toBeVisible();
        await expect(jobsPage.jobTitleHeading).toBeVisible();
        await expect(jobsPage.depositionBadge).toBeVisible();
        await expect(jobsPage.backToCaseButton).toBeVisible();
        await expect(jobsPage.editJobButton).toBeVisible();
        await expect(jobsPage.savePushToTMEButton).toBeVisible();
        await expect(jobsPage.artifactsHeading).toBeVisible();
        await expect(jobsPage.uploadArtifactButton).toBeVisible();
        await expect(jobsPage.sendToButton).toBeVisible();

        // Verify initial unassigned reporter state, then assign reporter in one flow
        await expect(jobsPage.assignedReporterSection).toBeVisible();
        await expect(jobsPage.noReporterAssignedMessage).toBeVisible();
        await expect(jobsPage.assignReporterButton).toBeVisible();

        await jobsPage.openAssignReporterModal();
        await expect(jobsPage.assignReporterDialog).toBeVisible();
        await expect(jobsPage.assignReporterCombobox).not.toContainText('Loading', { timeout: 10000 });

        await jobsPage.assignReporterCombobox.click();
        const listbox = page.locator('[role="listbox"]');
        await expect(listbox).toBeVisible();

        const options = page.getByRole('option');
        await expect(options.first()).toBeVisible();
        expect(await options.count()).toBeGreaterThan(0);

        const selectedUser = await options.first().innerText();
        await options.first().click();
        await expect(listbox).toBeHidden();
        await expect(jobsPage.assignReporterCombobox).toContainText(selectedUser);

        await jobsPage.submitAssignReporter();
        await expect(jobsPage.assignReporterDialog).toBeHidden();
        await expect(jobsPage.assignedReporterSection).toContainText(selectedUser);
    });
});
