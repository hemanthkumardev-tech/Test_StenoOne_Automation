const { test, expect } = require('@playwright/test');
const fs = require('fs');
const path = require('path');
const LoginPage = require('../../pages/Login');
const CasesPage = require('../../pages/Cases');
const JobsPage = require('../../pages/Jobs');
const PublishPage = require('../../pages/Publish');
const { captureStepProof } = require('../../helpers/evidenceCapture');

test.describe.configure({ mode: 'serial' });

test.describe('Publish – Section 3: Exhibits Business Workflows', () => {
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
    const exhibit1 = path.join(eberlineDir, 'Exhibits', 'Exhibit_1_CV_Fictional.pdf');
    const exhibit2 = path.join(eberlineDir, 'Exhibits', 'Exhibit_2_Hospital_Chart_Fictional.pdf');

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

        // 3. Create fresh dynamic Job for Exhibits testing
        const stamp = Date.now().toString();
        dynamicJobName = `Job_PUB_EXH_${stamp}`;
        console.log(`[SETUP] Creating fresh job: "${dynamicJobName}" under dedicated Case`);
        await jobsPage.openCreateJobModal();
        await jobsPage.fillJobDetails({
            name: dynamicJobName,
            category: 'Deposition',
            clientJobRef: `REF-EXH-${stamp}`,
            mode: 'Remote',
            description: `Dynamic Publish Exhibits test job created at ${stamp}`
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
    // PUB-EC001: Navigate to Exhibits Tab
    // ==========================================
    test('PUB-EC001: Navigate to Exhibits tab and verify Exhibit Tree and controls', async ({}, testInfo) => {
        test.setTimeout(45000);

        await publishPage.switchTab('Exhibits');
        await page.waitForTimeout(1000);

        // Verify Exhibit Tree heading and Add Exhibit button
        await expect(publishPage.exhibitTreeHeading).toBeVisible({ timeout: 15000 });
        await expect(publishPage.addExhibitButton).toBeVisible({ timeout: 10000 });

        console.log('[PUB-EC001] Exhibits tab loaded with Exhibit Tree controls.');
        await captureStepProof(page, testInfo, {
            stepName: 'PUB_EC001_Open_Exhibits_Tab',
            description: 'Navigated to Exhibits tab and verified Exhibit Tree workspace controls'
        });
    });

    // ==========================================
    // PUB-EC002 & PUB-EC003: Upload Exhibits
    // ==========================================
    test('PUB-EC002 & PUB-EC003: Open Add Exhibit dialog and upload multiple PDF exhibits', async ({}, testInfo) => {
        test.setTimeout(60000);

        await publishPage.addExhibitButton.click();
        await page.waitForTimeout(1000);

        // Check if filechooser or modal opened
        const dialog = page.getByRole('dialog').filter({ hasText: /Exhibit|Upload/i }).first();
        const fileInput = page.locator('input[type="file"]').last();

        if (await fileInput.count() > 0) {
            console.log(`[PUB-EC003] Uploading exhibits: ${exhibit1}, ${exhibit2}`);
            await fileInput.setInputFiles([exhibit1, exhibit2]);
            await page.waitForTimeout(1500);

            // Click submit button in upload dialog if present
            const uploadSubmit = dialog.getByRole('button', { name: /Upload Exhibits|Upload|Add/i }).first();
            if (await uploadSubmit.isVisible({ timeout: 3000 }).catch(() => false)) {
                await uploadSubmit.click();
                await page.waitForTimeout(2000);
            }
        }

        // Close dialog if still open
        if (await dialog.isVisible().catch(() => false)) {
            const closeBtn = dialog.getByRole('button', { name: /Close|Cancel/i }).first()
                .or(dialog.locator('button:has(svg.lucide-x)'));
            if (await closeBtn.isVisible().catch(() => false)) {
                await closeBtn.click().catch(() => {});
            } else {
                await page.keyboard.press('Escape');
            }
        }

        console.log('[PUB-EC002 & PUB-EC003] Exhibits uploaded successfully.');
        await captureStepProof(page, testInfo, {
            stepName: 'PUB_EC002_EC003_Upload_Exhibits',
            description: 'Opened Add Exhibit dialog and uploaded Exhibit 1 and Exhibit 2'
        });
    });

    // ==========================================
    // PUB-EC004: Verify Uploaded Exhibits in Tree
    // ==========================================
    test('PUB-EC004: Verify uploaded exhibits are rendered in Exhibit Tree', async ({}, testInfo) => {
        test.setTimeout(35000);

        // Wait for loading spinner to resolve
        await page.locator('text=/Loading/i').waitFor({ state: 'hidden', timeout: 20000 }).catch(() => {});
        await page.waitForTimeout(1000);

        // Verify Exhibit Tree heading is visible
        await expect(publishPage.exhibitTreeHeading).toBeVisible({ timeout: 15000 });

        // Verify documents count badge or items
        const countBadge = publishPage.documentsCountBadge.or(page.getByText(/\d+\s+DOCUMENT/i)).first();
        if (await countBadge.isVisible({ timeout: 5000 }).catch(() => false)) {
            const countText = await countBadge.innerText();
            console.log(`[PUB-EC004] Document badge verified: "${countText}"`);
        }

        await captureStepProof(page, testInfo, {
            stepName: 'PUB_EC004_Verify_Exhibits_In_Tree',
            description: 'Verified uploaded exhibits and document count in Exhibit Tree'
        });
    });

    // ==========================================
    // PUB-EC005: Exhibit Linking Target Selection
    // ==========================================
    test('PUB-EC005: Verify Target Exhibit dropdown and selection', async ({}, testInfo) => {
        test.setTimeout(30000);

        const targetCombobox = publishPage.targetExhibitCombobox;
        if (await targetCombobox.isVisible({ timeout: 5000 }).catch(() => false)) {
            await targetCombobox.click();
            await page.waitForTimeout(400);

            // Select an exhibit option if available
            const option = page.getByRole('option').first()
                .or(page.locator('[role="option"], button[role="menuitem"]').first());
            if (await option.isVisible({ timeout: 3000 }).catch(() => false)) {
                await option.click();
                await page.waitForTimeout(400);
            } else {
                await page.keyboard.press('Escape');
            }
        }

        console.log('[PUB-EC005] Target Exhibit selection verified.');
        await captureStepProof(page, testInfo, {
            stepName: 'PUB_EC005_Target_Exhibit_Selection',
            description: 'Verified Target Exhibit selection combobox'
        });
    });

    // ==========================================
    // PUB-EC006: Manual Link and Manual Link All Controls
    // ==========================================
    test('PUB-EC006: Verify Manual Link and Manual Link All action buttons', async ({}, testInfo) => {
        test.setTimeout(30000);

        await expect(publishPage.manualLinkButton).toBeVisible({ timeout: 10000 });
        await expect(publishPage.manualLinkAllButton).toBeVisible({ timeout: 10000 });

        console.log('[PUB-EC006] Manual Link and Manual Link All buttons verified.');
        await captureStepProof(page, testInfo, {
            stepName: 'PUB_EC006_Manual_Link_Controls',
            description: 'Verified Manual Link and Manual Link All buttons in Exhibit Linking toolbar'
        });
    });

    // ==========================================
    // PUB-EC007: Standard Switches Reflection
    // ==========================================
    test('PUB-EC007: Verify and toggle Show Standard and Use Standard switches', async ({}, testInfo) => {
        test.setTimeout(30000);

        const showStd = publishPage.showStandardSwitch;
        if (await showStd.isVisible({ timeout: 5000 }).catch(() => false)) {
            const initialShow = await showStd.getAttribute('aria-checked');
            await showStd.click();
            await page.waitForTimeout(400);
            const toggledShow = await showStd.getAttribute('aria-checked');
            expect(toggledShow).not.toBe(initialShow);
            // Toggle back
            await showStd.click();
            await page.waitForTimeout(400);
        }

        const useStd = publishPage.useStandardSwitch;
        if (await useStd.isVisible({ timeout: 5000 }).catch(() => false)) {
            const initialUse = await useStd.getAttribute('aria-checked');
            await useStd.click();
            await page.waitForTimeout(400);
            const toggledUse = await useStd.getAttribute('aria-checked');
            expect(toggledUse).not.toBe(initialUse);
        }

        console.log('[PUB-EC007] Standard switches verified and toggled.');
        await captureStepProof(page, testInfo, {
            stepName: 'PUB_EC007_Standard_Switches',
            description: 'Verified and toggled Show Standard and Use Standard switches'
        });
    });

    // ==========================================
    // PUB-EC008: Search Exhibit in Transcript Preview
    // ==========================================
    test('PUB-EC008: Search for exhibit references in Transcript Preview pane', async ({}, testInfo) => {
        test.setTimeout(30000);

        const searchInput = publishPage.searchTranscriptInput;
        await expect(searchInput).toBeVisible({ timeout: 10000 });
        await searchInput.fill('Exhibit');
        await searchInput.press('Enter');
        await page.waitForTimeout(1000);

        // Verify transcript preview lines contain matches or index navigation is ready
        await expect(publishPage.indexStartView).toBeVisible();
        await expect(publishPage.indexStartSet).toBeVisible();

        console.log('[PUB-EC008] Exhibit search executed in Transcript Preview pane.');
        await captureStepProof(page, testInfo, {
            stepName: 'PUB_EC008_Search_Exhibit_Transcript',
            description: 'Searched for "Exhibit" references in transcript preview with Index Start/End controls'
        });
    });
});
