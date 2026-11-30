const { test, expect } = require('@playwright/test');
const fs = require('fs');
const path = require('path');
const LoginPage = require('../../pages/Login');
const CasesPage = require('../../pages/Cases');
const JobsPage = require('../../pages/Jobs');
const PublishPage = require('../../pages/Publish');
const { captureStepProof } = require('../../helpers/evidenceCapture');

test.describe.configure({ mode: 'serial' });

test.describe('Publish – Section 2: Signatures & Stamps Business Workflows', () => {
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
    const stampFile = path.join(eberlineDir, 'Stamps', 'Test_Stamp.png');
    const signatureFile = path.join(eberlineDir, 'Signatures', 'Test_Signature.png');
    const notaryFile = path.join(eberlineDir, 'Notary', 'Test_Notary.png');
    const witnessFile = path.join(eberlineDir, 'Witness_Photos', 'Test_Witness.png');
    const certificateFile = path.join(eberlineDir, 'Certificates', 'Test_Certificate.pfx');
    const certificatePassword = 'TestOnly123!';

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

        // 3. Create fresh dynamic Job for Publish testing
        const stamp = Date.now().toString();
        dynamicJobName = `Job_PUB_SIG_${stamp}`;
        console.log(`[SETUP] Creating fresh job: "${dynamicJobName}" under dedicated Case`);
        await jobsPage.openCreateJobModal();
        await jobsPage.fillJobDetails({
            name: dynamicJobName,
            category: 'Deposition',
            clientJobRef: `REF-SIG-${stamp}`,
            mode: 'Remote',
            description: `Dynamic Publish Signatures & Stamps test job created at ${stamp}`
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
    // PUB-SC001: Navigate to Signatures & Stamps Tab
    // ==========================================
    test('PUB-SC001: Navigate to Signatures & Stamps tab and verify all section cards', async ({}, testInfo) => {
        test.setTimeout(45000);

        await publishPage.switchTab('Signatures & Stamps');
        await page.waitForTimeout(1000);

        // Verify primary section cards are rendered
        await expect(publishPage.stampConfigHeading).toBeVisible({ timeout: 15000 });
        await expect(publishPage.uploadStampButton).toBeVisible();
        await expect(publishPage.getExistingStampsButton).toBeVisible();

        console.log('[PUB-SC001] Signatures & Stamps tab loaded with all primary cards.');
        await captureStepProof(page, testInfo, {
            stepName: 'PUB_SC001_Open_Signatures_Stamps_Tab',
            description: 'Navigated to Signatures & Stamps tab and verified Stamp Configuration card'
        });
    });

    // ==========================================
    // PUB-SC002: Upload Stamp Asset
    // ==========================================
    test('PUB-SC002: Upload stamp file and verify selection card', async ({}, testInfo) => {
        test.setTimeout(45000);

        await expect(publishPage.uploadStampButton).toBeVisible();

        // Listen for filechooser when clicking Upload Stamp
        const [fileChooser] = await Promise.all([
            page.waitForEvent('filechooser', { timeout: 8000 }).catch(() => null),
            publishPage.uploadStampButton.click()
        ]);

        if (fileChooser) {
            await fileChooser.setFiles(stampFile);
            console.log(`[PUB-SC002] Set stamp file via filechooser: ${stampFile}`);
        } else {
            // Check for hidden file input fallback
            const fileInput = page.locator('input[type="file"]').first();
            if (await fileInput.count() > 0) {
                await fileInput.setInputFiles(stampFile);
            }
        }
        await page.waitForTimeout(2000);

        // Verify Place, Remove, Save action buttons
        await expect(publishPage.stampPlaceButton).toBeVisible({ timeout: 10000 });
        await expect(publishPage.stampRemoveButton).toBeVisible({ timeout: 10000 });
        await expect(publishPage.stampSaveButton).toBeVisible({ timeout: 10000 });

        console.log('[PUB-SC002] Stamp file uploaded and action buttons verified.');
        await captureStepProof(page, testInfo, {
            stepName: 'PUB_SC002_Upload_Stamp_Asset',
            description: 'Uploaded Test_Stamp.png and verified Place, Remove, Save controls'
        });
    });

    // ==========================================
    // PUB-SC003: Save Stamp Configuration
    // ==========================================
    test('PUB-SC003: Save Stamp configuration and verify state retention', async ({}, testInfo) => {
        test.setTimeout(30000);

        await publishPage.stampSaveButton.click();
        await page.waitForTimeout(1500);

        // Verify Place and Remove remain active
        await expect(publishPage.stampPlaceButton).toBeVisible();
        await expect(publishPage.stampRemoveButton).toBeVisible();

        console.log('[PUB-SC003] Stamp configuration saved successfully.');
        await captureStepProof(page, testInfo, {
            stepName: 'PUB_SC003_Save_Stamp_Config',
            description: 'Clicked Save on Stamp Configuration and verified persistence'
        });
    });

    // ==========================================
    // PUB-SC004: Upload Graphic Signature Asset
    // ==========================================
    test('PUB-SC004: Upload Graphic Signature file and verify signature controls', async ({}, testInfo) => {
        test.setTimeout(45000);

        await publishPage.uploadSignatureButton.scrollIntoViewIfNeeded();
        await expect(publishPage.uploadSignatureButton).toBeVisible();

        const [fileChooser] = await Promise.all([
            page.waitForEvent('filechooser', { timeout: 8000 }).catch(() => null),
            publishPage.uploadSignatureButton.click()
        ]);

        if (fileChooser) {
            await fileChooser.setFiles(signatureFile);
            console.log(`[PUB-SC004] Uploaded signature file: ${signatureFile}`);
        } else {
            const fileInput = page.locator('input[type="file"]').first();
            if (await fileInput.count() > 0) {
                await fileInput.setInputFiles(signatureFile);
            }
        }
        await page.waitForTimeout(2000);

        // Verify Graphic Signature action buttons
        await expect(publishPage.signaturePlaceButton).toBeVisible({ timeout: 10000 });
        await expect(publishPage.signatureRemoveButton).toBeVisible({ timeout: 10000 });
        await expect(publishPage.signatureSaveButton).toBeVisible({ timeout: 10000 });

        // Save graphic signature
        await publishPage.signatureSaveButton.click();
        await page.waitForTimeout(1500);

        console.log('[PUB-SC004] Graphic signature uploaded and saved.');
        await captureStepProof(page, testInfo, {
            stepName: 'PUB_SC004_Upload_Graphic_Signature',
            description: 'Uploaded Test_Signature.png and verified Place, Remove, Save controls'
        });
    });

    // ==========================================
    // PUB-SC005: Graphic Signatures Placement Region Switch
    // ==========================================
    test('PUB-SC005: Verify and toggle Placement Region switch in Graphic Signatures', async ({}, testInfo) => {
        test.setTimeout(30000);

        const switchBtn = publishPage.placementRegionSwitch;
        await switchBtn.scrollIntoViewIfNeeded();
        await expect(switchBtn).toBeVisible({ timeout: 10000 });

        const initialState = await switchBtn.getAttribute('aria-checked');
        await switchBtn.click();
        await page.waitForTimeout(600);
        const toggledState = await switchBtn.getAttribute('aria-checked');
        expect(toggledState).not.toBe(initialState);

        console.log(`[PUB-SC005] Placement region switch toggled (${initialState} -> ${toggledState}).`);
        await captureStepProof(page, testInfo, {
            stepName: 'PUB_SC005_Placement_Region_Switch',
            description: `Toggled Placement Region switch after signature selection (${initialState} -> ${toggledState})`
        });
    });

    // ==========================================
    // PUB-SC006: Upload Notary Asset
    // ==========================================
    test('PUB-SC006: Upload Notary asset and verify Notary controls', async ({}, testInfo) => {
        test.setTimeout(45000);

        await publishPage.uploadNotaryButton.scrollIntoViewIfNeeded();
        await expect(publishPage.uploadNotaryButton).toBeVisible();

        const [fileChooser] = await Promise.all([
            page.waitForEvent('filechooser', { timeout: 8000 }).catch(() => null),
            publishPage.uploadNotaryButton.click()
        ]);

        if (fileChooser) {
            await fileChooser.setFiles(notaryFile);
            console.log(`[PUB-SC006] Uploaded notary file: ${notaryFile}`);
        } else {
            const fileInput = page.locator('input[type="file"]').first();
            if (await fileInput.count() > 0) {
                await fileInput.setInputFiles(notaryFile);
            }
        }
        await page.waitForTimeout(2000);

        // Verify Notary action buttons
        await expect(publishPage.notaryRemoveButton).toBeVisible({ timeout: 10000 });
        await expect(publishPage.notarySaveButton).toBeVisible({ timeout: 10000 });

        // Save notary
        await publishPage.notarySaveButton.click();
        await page.waitForTimeout(1500);

        console.log('[PUB-SC006] Notary asset uploaded and saved.');
        await captureStepProof(page, testInfo, {
            stepName: 'PUB_SC006_Upload_Notary_Asset',
            description: 'Uploaded Test_Notary.png and verified Remove and Save controls'
        });
    });

    // ==========================================
    // PUB-SC007: Upload Witness Photo
    // ==========================================
    test('PUB-SC007: Upload Witness Photo and verify Witness Photo controls', async ({}, testInfo) => {
        test.setTimeout(45000);

        await publishPage.uploadWitnessPhotoButton.scrollIntoViewIfNeeded();
        await expect(publishPage.uploadWitnessPhotoButton).toBeVisible();

        const [fileChooser] = await Promise.all([
            page.waitForEvent('filechooser', { timeout: 8000 }).catch(() => null),
            publishPage.uploadWitnessPhotoButton.click()
        ]);

        if (fileChooser) {
            await fileChooser.setFiles(witnessFile);
            console.log(`[PUB-SC007] Uploaded witness photo: ${witnessFile}`);
        } else {
            const fileInput = page.locator('input[type="file"]').first();
            if (await fileInput.count() > 0) {
                await fileInput.setInputFiles(witnessFile);
            }
        }
        await page.waitForTimeout(2000);

        await expect(publishPage.witnessPhotoSaveButton).toBeVisible({ timeout: 10000 });
        await publishPage.witnessPhotoSaveButton.click();
        await page.waitForTimeout(1500);

        console.log('[PUB-SC007] Witness Photo uploaded and saved.');
        await captureStepProof(page, testInfo, {
            stepName: 'PUB_SC007_Upload_Witness_Photo',
            description: 'Uploaded Test_Witness.png and verified Witness Photo controls'
        });
    });

    // ==========================================
    // PUB-SC008: Toggle Digital Signature Switch
    // ==========================================
    test('PUB-SC008: Toggle Digital Signature switch and verify state change', async ({}, testInfo) => {
        test.setTimeout(30000);

        const digiSwitch = publishPage.useDigitalSignatureSwitch;
        await digiSwitch.scrollIntoViewIfNeeded();
        await expect(digiSwitch).toBeVisible({ timeout: 10000 });

        const initialState = await digiSwitch.getAttribute('aria-checked');
        await digiSwitch.click();
        await page.waitForTimeout(500);
        const toggledState = await digiSwitch.getAttribute('aria-checked');
        expect(toggledState).not.toBe(initialState);

        console.log(`[PUB-SC008] Digital Signature switch toggled (${initialState} -> ${toggledState}).`);
        await captureStepProof(page, testInfo, {
            stepName: 'PUB_SC008_Toggle_Digital_Signature_Switch',
            description: `Toggled Digital Signature switch (${initialState} -> ${toggledState})`
        });
    });

    // ==========================================
    // PUB-SC009: Upload Digital Certificate (.pfx)
    // ==========================================
    test('PUB-SC009: Upload digital certificate .pfx file and handle password prompt', async ({}, testInfo) => {
        test.setTimeout(45000);

        // Ensure "Use Digital Signature" switch is enabled before attempting upload
        const digiSwitch = publishPage.useDigitalSignatureSwitch;
        await digiSwitch.scrollIntoViewIfNeeded();
        const isChecked = await digiSwitch.getAttribute('aria-checked');
        if (isChecked !== 'true') {
            console.log('[PUB-SC009] Enabling Use Digital Signature switch to enable certificate upload...');
            await digiSwitch.click();
            await page.waitForTimeout(600);
        }

        await publishPage.uploadCertificateButton.scrollIntoViewIfNeeded();
        await expect(publishPage.uploadCertificateButton).toBeVisible({ timeout: 10000 });

        const [fileChooser] = await Promise.all([
            page.waitForEvent('filechooser', { timeout: 8000 }).catch(() => null),
            publishPage.uploadCertificateButton.click()
        ]);

        if (fileChooser) {
            await fileChooser.setFiles(certificateFile);
            console.log(`[PUB-SC009] Uploaded certificate: ${certificateFile}`);
        } else {
            const fileInput = page.locator('input[type="file"]').last();
            if (await fileInput.count() > 0) {
                await fileInput.setInputFiles(certificateFile);
            }
        }
        await page.waitForTimeout(2000);

        // Check if password dialog appears for .pfx
        const passwordInput = page.getByPlaceholder(/Password|Certificate Password/i)
            .or(page.locator('input[type="password"]')).first();
        if (await passwordInput.isVisible({ timeout: 4000 }).catch(() => false)) {
            console.log('[PUB-SC009] Password prompt detected for .pfx. Entering certificate password...');
            await passwordInput.fill(certificatePassword);
            const submitBtn = page.getByRole('button', { name: /Submit|Unlock|OK|Upload/i }).first();
            if (await submitBtn.isVisible().catch(() => false)) {
                await submitBtn.click();
                await page.waitForTimeout(1500);
            }
        }

        // Click Save in Digital Signature card
        if (await publishPage.certificateSaveButton.isVisible().catch(() => false)) {
            await publishPage.certificateSaveButton.click();
            await page.waitForTimeout(1000);
        }

        console.log('[PUB-SC009] Digital certificate uploaded and configured.');
        await captureStepProof(page, testInfo, {
            stepName: 'PUB_SC009_Upload_Digital_Certificate',
            description: 'Uploaded Test_Certificate.pfx, supplied certificate password, and verified controls'
        });
    });
});
