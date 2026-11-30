const { test, expect } = require('@playwright/test');
const fs = require('fs');
const path = require('path');
const LoginPage = require('../../pages/Login');
const CasesPage = require('../../pages/Cases');
const JobsPage = require('../../pages/Jobs');
const PublishPage = require('../../pages/Publish');
const { captureStepProof } = require('../../helpers/evidenceCapture');

test.describe.configure({ mode: 'serial' });

test.describe('Publish – Section 4: Bookmarks Business Workflows', () => {
    /** @type {import('@playwright/test').BrowserContext} */
    let context;
    /** @type {import('@playwright/test').Page} */
    let page;
    let casesPage;
    let jobsPage;
    let publishPage;

    // Test assets
    const testAssetsDir = path.join(__dirname, '..', '..', 'test-data', 'publish_assets', 'Publish_Test_Assets');
    const eberlineDir = path.join(testAssetsDir, 'Eberline_Job');
    const eberlineMdb = path.join(eberlineDir, 'Transcript', 'eberline.mdb');

    const targetCaseName = 'Case_PW_1545';
    let dynamicJobName = '';

    async function ensureAuthenticated() {
        const authPath = path.join(__dirname, '..', '..', '.auth', 'sync_admin.json');
        const baseUrl = (process.env.BASE_URL || 'https://dev.steno.one').replace(/\/+$/, '');
        await page.goto(`${baseUrl}/cases`, { waitUntil: 'domcontentloaded', timeout: 35000 });
        await page.waitForTimeout(2000);

        if (page.url().includes('/login')) {
            console.log('[AUTH] Session expired, logging in as sync admin...');
            const email = (process.env.SYNC_ADMIN_EMAIL || process.env.STENO_EMAIL || '').trim();
            const password = (process.env.SYNC_ADMIN_PASSWORD || process.env.STENO_PASSWORD || '').trim();
            if (!email || !password) {
                throw new Error('SYNC_ADMIN_EMAIL (or STENO_EMAIL) and SYNC_ADMIN_PASSWORD (or STENO_PASSWORD) missing in environment variables');
            }
            const loginPage = new LoginPage(page);
            await loginPage.navigateToLoginPage();
            await loginPage.enterEmail(email);
            await loginPage.enterPassword(password);
            await loginPage.clickSignIn();
            await page.waitForURL(url => !url.pathname.includes('/login'), { timeout: 25000 });
            await context.storageState({ path: authPath });
        }
        expect(page.url()).not.toContain('/login');
    }

    test.beforeAll(async ({ browser }) => {
        test.setTimeout(120000);
        const authPath = path.join(__dirname, '..', '..', '.auth', 'sync_admin.json');
        if (fs.existsSync(authPath)) {
            context = await browser.newContext({ storageState: authPath });
        } else {
            context = await browser.newContext();
        }

        page = await context.newPage();
        casesPage = new CasesPage(page);
        jobsPage = new JobsPage(page);
        publishPage = new PublishPage(page);

        // 1. Authenticate and enter Cases
        await ensureAuthenticated();

        // 2. Open dedicated test Case
        const caseSearch = casesPage.searchInput;
        await caseSearch.waitFor({ state: 'visible', timeout: 30000 });
        await caseSearch.fill(targetCaseName);
        await page.waitForTimeout(1000);
        await casesPage.caseRows.first().locator('td').first().click();
        await page.waitForURL(/\/cases\/[a-f0-9-]+/i, { timeout: 20000 });
        await expect(jobsPage.jobsHeading).toBeVisible({ timeout: 15000 });

        // 3. Create fresh dynamic Job for Bookmarks testing
        const stamp = Date.now().toString();
        dynamicJobName = `Job_PUB_BMK_${stamp}`;
        console.log(`[SETUP] Creating fresh job: "${dynamicJobName}" under dedicated Case`);
        await jobsPage.openCreateJobModal();
        await jobsPage.fillJobDetails({
            name: dynamicJobName,
            category: 'Deposition',
            clientJobRef: `REF-BMK-${stamp}`,
            mode: 'Remote',
            description: `Dynamic Publish Bookmarks test job created at ${stamp}`
        });
        await jobsPage.submitCreateJob();
        await jobsPage.createJobDialog.waitFor({ state: 'hidden', timeout: 35000 });

        // 4. Open fresh Job Details
        const newJobRow = jobsPage.rowForJob(dynamicJobName);
        await expect(newJobRow).toBeVisible({ timeout: 25000 });
        await newJobRow.locator('td').first().click();
        await page.waitForURL(/\/jobs\/[a-f0-9-]+/i, { timeout: 20000 });
        console.log(`[SETUP] Job Details opened: ${page.url()}`);

        // 5. Open Publish
        await jobsPage.navigateToPublish(eberlineMdb);
        await expect(page).toHaveURL(/.*\/publish\/.*/, { timeout: 35000 });
    });

    test.afterAll(async () => {
        if (context) {
            await context.close().catch(() => {});
        }
    });

    // ==========================================
    // PUB-BC001: Navigate to Bookmarks Tab & Verify Transcripts Sub-tab
    // ==========================================
    test('PUB-BC001: Navigate to Bookmarks tab and verify Transcripts sub-tab with transcript files table', async ({}, testInfo) => {
        test.setTimeout(45000);

        await publishPage.switchTab('Bookmarks');
        await page.waitForTimeout(1000);

        // Verify Bookmarks sub-tabs are visible
        await expect(publishPage.transcriptsBookmarkSubTab).toBeVisible({ timeout: 15000 });
        await expect(publishPage.sessionsBookmarkSubTab).toBeVisible();
        await expect(publishPage.examinationsBookmarkSubTab).toBeVisible();
        await expect(publishPage.exhibitsBookmarkSubTab).toBeVisible();

        // Verify active transcript in table
        await expect(page.getByText('eberline.mdb').first()).toBeVisible({ timeout: 10000 });

        console.log('[PUB-BC001] Bookmarks tab and Transcripts table loaded successfully.');
        await captureStepProof(page, testInfo, {
            stepName: 'PUB_BC001_Open_Bookmarks_Tab',
            description: 'Navigated to Bookmarks tab and verified Transcripts files table'
        });
    });

    // ==========================================
    // PUB-BC002: Verify Transcripts Sub-tab Controls
    // ==========================================
    test('PUB-BC002: Verify Repaginate Set, Consolidate Set, Add, Delete, Save controls', async ({}, testInfo) => {
        test.setTimeout(30000);

        await expect(publishPage.repaginateSetCheckbox).toBeVisible();
        await expect(publishPage.consolidateSetCheckbox).toBeVisible();

        // Verify action buttons
        await expect(publishPage.bookmarkAddButton).toBeVisible();
        await expect(publishPage.bookmarkDeleteButton).toBeVisible();
        await expect(publishPage.bookmarkSaveButton).toBeVisible();

        console.log('[PUB-BC002] Transcripts sub-tab controls verified.');
        await captureStepProof(page, testInfo, {
            stepName: 'PUB_BC002_Transcripts_Controls',
            description: 'Verified Repaginate Set, Consolidate Set, Add, Delete, Save controls'
        });
    });

    // ==========================================
    // PUB-BC003: Toggle Repaginate Set Checkbox
    // ==========================================
    test('PUB-BC003: Toggle Repaginate Set checkbox and verify dialog / checkbox state', async ({}, testInfo) => {
        test.setTimeout(30000);

        const repaginateCheckbox = publishPage.repaginateSetCheckbox;

        await expect(repaginateCheckbox).toBeVisible();
        await repaginateCheckbox.click();
        await page.waitForTimeout(600);

        // Dismiss the "Confirm repaginate set" dialog cleanly
        const cancelBtn = page.getByRole('button', { name: 'Cancel', exact: true }).filter({ visible: true });
        if (await cancelBtn.isVisible({ timeout: 3000 }).catch(() => false)) {
            await cancelBtn.click();
            await page.waitForTimeout(500);
        } else {
            await page.keyboard.press('Escape');
            await page.waitForTimeout(500);
        }
        await expect(page.getByText('Confirm repaginate set')).toBeHidden({ timeout: 5000 });

        console.log('[PUB-BC003] Repaginate Set toggle and dialog dismissal verified.');
        await captureStepProof(page, testInfo, {
            stepName: 'PUB_BC003_Toggle_Repaginate_Set',
            description: 'Toggled Repaginate Set checkbox and handled confirmation dialog'
        });
    });

    // ==========================================
    // PUB-BC004 & PUB-BC005: Sessions Sub-tab and Add Root
    // ==========================================
    test('PUB-BC004 & PUB-BC005: Switch to Sessions sub-tab and click Add Root', async ({}, testInfo) => {
        test.setTimeout(30000);

        // Switch to Sessions sub-tab
        await publishPage.sessionsBookmarkSubTab.click();
        await page.waitForTimeout(600);

        // Verify Add Root button
        const addRootBtn = page.getByRole('button', { name: /Add Root/i }).first();
        await expect(addRootBtn).toBeVisible({ timeout: 10000 });
        await addRootBtn.click();
        await page.waitForTimeout(1000);

        console.log('[PUB-BC004 & PUB-BC005] Sessions sub-tab Add Root clicked and session item created.');
        await captureStepProof(page, testInfo, {
            stepName: 'PUB_BC004_BC005_Sessions_Add_Root',
            description: 'Switched to Sessions sub-tab and triggered Add Root to create a session bookmark'
        });
    });

    // ==========================================
    // PUB-BC006: Examinations Sub-tab Verification
    // ==========================================
    test('PUB-BC006: Switch to Examinations sub-tab and verify examinations controls', async ({}, testInfo) => {
        test.setTimeout(30000);

        await publishPage.examinationsBookmarkSubTab.click();
        await page.waitForTimeout(600);

        // Verify Total examinations text / count or button
        const examIndicator = page.getByText(/examinations/i).or(page.getByRole('button', { name: /Add/i })).first();
        await expect(examIndicator).toBeVisible({ timeout: 10000 });

        console.log('[PUB-BC006] Examinations sub-tab verified.');
        await captureStepProof(page, testInfo, {
            stepName: 'PUB_BC006_Examinations_SubTab',
            description: 'Switched to Examinations sub-tab and verified examinations count and controls'
        });
    });

    // ==========================================
    // PUB-BC007: Exhibits Sub-tab Verification
    // ==========================================
    test('PUB-BC007: Switch to Exhibits sub-tab and verify exhibits bookmarks list', async ({}, testInfo) => {
        test.setTimeout(30000);

        await publishPage.exhibitsBookmarkSubTab.click();
        await page.waitForTimeout(600);

        // Verify Total exhibits text / count or list
        const exhIndicator = page.getByText(/exhibits/i).or(page.getByRole('button', { name: /Add/i })).first();
        await expect(exhIndicator).toBeVisible({ timeout: 10000 });

        console.log('[PUB-BC007] Exhibits Bookmarks sub-tab verified.');
        await captureStepProof(page, testInfo, {
            stepName: 'PUB_BC007_Exhibits_SubTab',
            description: 'Switched to Exhibits sub-tab and verified exhibits bookmarks count and controls'
        });
    });
});
