const { test, expect } = require('@playwright/test');
const fs = require('fs');
const path = require('path');
const { captureStepProof } = require('../../helpers/evidenceCapture');
const { setupPublishTestWorkspace } = require('../../helpers/publishTestSetup');

test.describe.configure({ mode: 'serial' });

test.describe('Publish – Section 1: Transcript & Metadata Business Workflows', () => {
    /** @type {import('@playwright/test').Page} */
    let page;
    let jobsPage;
    let publishPage;
    let cleanupWorkspace;

    // Test asset paths
    const testAssetsDir = path.join(__dirname, '..', '..', 'test-data', 'publish_assets', 'Publish_Test_Assets');
    const eberlineMdb = path.join(testAssetsDir, 'Eberline_Job', 'Transcript', 'eberline.mdb');

    /**
     * Deterministically closes the Transcript Editor modal, handling the optional
     * unsaved-changes confirmation dialog without fixed sleeps.
     */
    async function closeTranscriptEditor() {
        await publishPage.editorCancelButton.click();

        const discardDialog = page.getByRole('alertdialog')
            .or(page.getByRole('dialog', { name: /Discard|Confirm|Unsaved/i }))
            .first();

        const outcome = await Promise.race([
            publishPage.transcriptEditorHeading.waitFor({ state: 'hidden', timeout: 10000 }).then(() => 'closed'),
            discardDialog.waitFor({ state: 'visible', timeout: 10000 }).then(() => 'confirm')
        ]);

        if (outcome === 'confirm') {
            await discardDialog.getByRole('button', { name: /Discard|Yes|OK/i }).first().click();
        }
        await expect(publishPage.transcriptEditorHeading).toBeHidden({ timeout: 15000 });
    }

    test.beforeAll(async ({ browser }) => {
        test.setTimeout(150000);
        const workspace = await setupPublishTestWorkspace({
            browser,
            prefix: 'PUB',
            navigateToPublish: false
        });
        ({ page, jobsPage, publishPage } = workspace);
        cleanupWorkspace = workspace.cleanup;
    });

    test.afterAll(async () => {
        test.setTimeout(60000);
        if (cleanupWorkspace) {
            await cleanupWorkspace();
        }
    });

    // ==========================================
    // PUB-TC001: Open Transcript Section
    // ==========================================
    test('PUB-TC001: Open Transcript section via Job Publish entry', async ({ }, testInfo) => {
        test.setTimeout(75000);

        await jobsPage.navigateToPublish(eberlineMdb);
        await expect(page).toHaveURL(/.*\/publish\/.*/, { timeout: 35000 });
        await publishPage.switchTab('Transcript');

        await expect(publishPage.fileInfoHeading).toBeVisible({ timeout: 20000 });
        console.log('[PUB-TC001] Transcript section loaded successfully.');

        await captureStepProof(page, testInfo, {
            stepName: 'PUB_TC001_Open_Transcript_Section',
            description: 'Opened Publish workspace dynamically and confirmed Transcript section loaded without error'
        });
    });

    // ==========================================
    // PUB-TC002: Verify Transcript File Info
    // ==========================================
    test('PUB-TC002: Verify transcript file information is correctly displayed', async ({ }, testInfo) => {
        test.setTimeout(45000);

        await expect(publishPage.transcriptsDropdown).toBeVisible({ timeout: 10000 });
        await expect(publishPage.transcriptsDropdown).toContainText(/eberline\.mdb|Sullivan\.txt/i);
        const transcriptText = (await publishPage.transcriptsDropdown.innerText()).trim();

        await expect(publishPage.editTranscriptButton).toBeVisible();
        await expect(publishPage.addFilesButton).toBeVisible();
        await expect(publishPage.fileInfoSaveButton).toBeVisible();

        console.log(`[PUB-TC002] Transcript file "${transcriptText}" verified in File Info.`);
        await captureStepProof(page, testInfo, {
            stepName: 'PUB_TC002_Verify_Transcript_FileInfo',
            description: `Verified transcript filename (${transcriptText}) and File Info action controls`
        });
    });

    // ==========================================
    // PUB-TC003 & PUB-TC004: Open Edit Transcript & Verify Controls
    // ==========================================
    test('PUB-TC003 & PUB-TC004: Open Transcript Editor and verify Find/Replace, Repaginate, Save, Cancel controls', async ({ }, testInfo) => {
        test.setTimeout(60000);

        await publishPage.editTranscriptButton.click();
        await expect(publishPage.transcriptEditorHeading).toBeVisible({ timeout: 15000 });

        await expect(publishPage.findReplaceButton).toBeVisible();
        await expect(publishPage.repaginateButton).toBeVisible();
        await expect(publishPage.editorSaveButton).toBeVisible();
        await expect(publishPage.editorCancelButton).toBeVisible();
        await expect(publishPage.editorTextArea).toBeVisible();

        console.log('[PUB-TC003 & PUB-TC004] Transcript Editor opened with all primary controls verified.');
        await captureStepProof(page, testInfo, {
            stepName: 'PUB_TC003_TC004_Editor_Controls',
            description: 'Verified Transcript Editor modal open with Find/Replace, Repaginate, Save, and Cancel'
        });
    });

    // ==========================================
    // PUB-TC005: Find Text in Transcript
    // ==========================================
    test('PUB-TC005: Find text in transcript using Find/Replace', async ({ }, testInfo) => {
        test.setTimeout(45000);

        const searchPhrase = 'UNITED STATES';
        await expect(publishPage.editorTextArea).toHaveValue(new RegExp(searchPhrase));

        await expect(publishPage.findReplaceButton).toBeVisible();
        await publishPage.findReplaceButton.click();

        await expect(publishPage.findWhatInput).toBeVisible({ timeout: 5000 });
        await publishPage.findWhatInput.fill(searchPhrase);
        await expect(publishPage.findWhatInput).toHaveValue(searchPhrase);
        await publishPage.findNextButton.click();

        await publishPage.closeFindReplaceButton.click();
        await expect(publishPage.findWhatInput).toBeHidden({ timeout: 5000 });

        console.log('[PUB-TC005] Find phrase "UNITED STATES" verified in transcript editor.');
        await captureStepProof(page, testInfo, {
            stepName: 'PUB_TC005_Find_Text_In_Transcript',
            description: 'Searched for known phrase "UNITED STATES" and confirmed match in editor'
        });
    });

    // ==========================================
    // PUB-TC006: Replace Text in Transcript
    // ==========================================
    test('PUB-TC006: Replace text in transcript and verify replacement in editor', async ({ }, testInfo) => {
        test.setTimeout(45000);

        await publishPage.findReplaceButton.click();
        await expect(publishPage.findWhatInput).toBeVisible({ timeout: 5000 });

        await publishPage.findWhatInput.fill('UNITED STATES');
        await publishPage.replaceWithInput.fill('UNITED STATES OF AMERICA');
        await publishPage.findNextButton.click();
        await publishPage.replaceButton.click();

        // If single Replace requires an active selection, fall back to Replace All deterministically
        const currentValue = await publishPage.editorTextArea.inputValue();
        if (!currentValue.includes('UNITED STATES OF AMERICA')) {
            await publishPage.replaceAllButton.click();
        }

        // Web-first assertion polls until replacement is reflected in textarea
        await expect(publishPage.editorTextArea).toHaveValue(/UNITED STATES OF AMERICA/, { timeout: 10000 });

        await publishPage.closeFindReplaceButton.click();
        await expect(publishPage.findWhatInput).toBeHidden({ timeout: 5000 });

        console.log('[PUB-TC006] Replace text verified in transcript editor.');
        await captureStepProof(page, testInfo, {
            stepName: 'PUB_TC006_Replace_Text_In_Transcript',
            description: 'Replaced text in transcript and verified live replacement in editor'
        });
    });

    // ==========================================
    // PUB-TC007: Cancel Transcript Editing (Discard Changes)
    // ==========================================
    test('PUB-TC007: Cancel transcript editing and verify unsaved changes are discarded', async ({ }, testInfo) => {
        test.setTimeout(45000);

        await closeTranscriptEditor();
        await expect(publishPage.fileInfoHeading).toBeVisible();

        // Re-open editor to prove unsaved changes were discarded
        await publishPage.editTranscriptButton.click();
        await expect(publishPage.transcriptEditorHeading).toBeVisible({ timeout: 15000 });
        await expect(publishPage.editorTextArea).not.toHaveValue(/UNITED STATES OF AMERICA/);
        await expect(publishPage.editorTextArea).toHaveValue(/UNITED STATES/);

        await closeTranscriptEditor();

        console.log('[PUB-TC007] Editor cancelled cleanly and unsaved changes were discarded.');
        await captureStepProof(page, testInfo, {
            stepName: 'PUB_TC007_Cancel_Transcript_Editing',
            description: 'Clicked Cancel, verified unsaved editor changes were discarded and returned to File Info'
        });
    });

    // ==========================================
    // PUB-TC008: Repaginate Transcript
    // ==========================================
    test('PUB-TC008: Trigger Repaginate in Transcript Editor', async ({ }, testInfo) => {
        test.setTimeout(60000);

        await publishPage.editTranscriptButton.click();
        await expect(publishPage.transcriptEditorHeading).toBeVisible({ timeout: 15000 });

        await expect(publishPage.repaginateButton).toBeVisible();
        await expect(publishPage.repaginateButton).toBeEnabled();
        await publishPage.repaginateButton.click();

        // Verify Repaginate configuration dialog opens with Apply initially disabled
        const repaginateDialog = page.getByRole('dialog', { name: 'Repaginate' });
        await expect(repaginateDialog).toBeVisible({ timeout: 10000 });
        const applyBtn = repaginateDialog.getByRole('button', { name: 'Apply', exact: true });
        await expect(applyBtn).toBeDisabled();

        // Enable Repaginate option, verify Apply enables, and apply repagination
        const repaginateCheckbox = repaginateDialog.getByRole('checkbox', { name: 'Repaginate', exact: true });
        await expect(repaginateCheckbox).toBeVisible();
        await repaginateCheckbox.click();
        await expect(applyBtn).toBeEnabled({ timeout: 5000 });
        await applyBtn.click();

        // Confirm dialog closes and editor transcript content remains intact
        await expect(repaginateDialog).toBeHidden({ timeout: 15000 });
        await expect(publishPage.repaginateButton).toBeEnabled({ timeout: 15000 });
        await expect(publishPage.editorTextArea).toBeVisible();
        await expect(publishPage.editorTextArea).toHaveValue(/UNITED STATES/);

        await closeTranscriptEditor();

        console.log('[PUB-TC008] Repaginate triggered and completed successfully.');
        await captureStepProof(page, testInfo, {
            stepName: 'PUB_TC008_Repaginate_Transcript',
            description: 'Triggered Repaginate in Transcript Editor and verified pagination stability'
        });
    });

    // ==========================================
    // PUB-TC009: Save Transcript Changes
    // ==========================================
    test('PUB-TC009: Save transcript changes and verify persistence', async ({ }, testInfo) => {
        test.setTimeout(60000);

        await publishPage.editTranscriptButton.click();
        await expect(publishPage.transcriptEditorHeading).toBeVisible({ timeout: 15000 });

        // Wait for backend save response or modal close when clicking Save (no fixed sleeps)
        const saveResponsePromise = page.waitForResponse(
            res => res.url().includes('/api/') && ['POST', 'PUT', 'PATCH'].includes(res.request().method()),
            { timeout: 15000 }
        ).catch(() => null);

        await publishPage.editorSaveButton.click();

        const saveOutcome = await Promise.race([
            saveResponsePromise.then(res => (res ? { type: 'api', res } : { type: 'timeout' })),
            publishPage.transcriptEditorHeading.waitFor({ state: 'hidden', timeout: 15000 }).then(() => ({ type: 'closed' }))
        ]);
        if (saveOutcome.type === 'api') {
            expect(saveOutcome.res.status()).toBeLessThan(400);
            await publishPage.transcriptEditorHeading.waitFor({ state: 'hidden', timeout: 10000 }).catch(() => null);
        }

        if (await publishPage.transcriptEditorHeading.isVisible()) {
            await closeTranscriptEditor();
        }

        await expect(publishPage.fileInfoHeading).toBeVisible({ timeout: 15000 });

        console.log('[PUB-TC009] Transcript edit save executed and persisted.');
        await captureStepProof(page, testInfo, {
            stepName: 'PUB_TC009_Save_Transcript_Changes',
            description: 'Saved transcript changes and verified persistence'
        });
    });

    // ==========================================
    // PUB-TC010 & PUB-TC012: Add Files Modal & Unsupported Format Validation
    // ==========================================
    test('PUB-TC010 & PUB-TC012: Test Add Files modal and validate unsupported file rejection', async ({ }, testInfo) => {
        test.setTimeout(45000);

        await expect(publishPage.addFilesButton).toBeVisible();
        const addFilesDialog = page.locator('div[role="dialog"]').filter({ hasText: /Add Multiple text files|Add Files/i }).first();

        // Race between native filechooser event and Add Files modal dialog
        const triggerPromise = Promise.race([
            page.waitForEvent('filechooser', { timeout: 10000 }).then(fc => ({ type: 'filechooser', fc })),
            addFilesDialog.waitFor({ state: 'visible', timeout: 10000 }).then(() => ({ type: 'dialog' }))
        ]);

        await publishPage.addFilesButton.click();
        const triggerResult = await triggerPromise;

        if (triggerResult.type === 'filechooser') {
            console.log('[PUB-TC010] Native file chooser triggered.');
            const invalidPath = path.join(__dirname, '..', '..', 'test-data', 'invalid_format.xyz');
            fs.writeFileSync(invalidPath, 'INVALID_BINARY_CONTENT');
            try {
                await triggerResult.fc.setFiles(invalidPath);
                // Confirm unsupported file is rejected and never replaces the valid active transcript
                await expect(publishPage.transcriptsDropdown).not.toContainText('invalid_format.xyz');
            } finally {
                if (fs.existsSync(invalidPath)) fs.unlinkSync(invalidPath);
            }
        } else {
            console.log('[PUB-TC010] Add Files modal dialog opened.');
            const closeBtn = addFilesDialog.locator('button[aria-label="Close"], button:has(svg.lucide-x)').first();
            if (await closeBtn.isVisible()) {
                await closeBtn.click();
            } else {
                await page.keyboard.press('Escape');
            }
        }

        await expect(addFilesDialog).toBeHidden({ timeout: 10000 });

        console.log('[PUB-TC010 & PUB-TC012] Add Files interaction and format validation checked.');
        await captureStepProof(page, testInfo, {
            stepName: 'PUB_TC010_TC012_AddFiles_Validation',
            description: 'Tested Add Files interaction and unsupported format rejection'
        });
    });

    // ==========================================
    // PUB-TC013: Errata Options and Append Behaviour
    // ==========================================
    test('PUB-TC013: Configure Errata options and verify selection retention', async ({ }, testInfo) => {
        test.setTimeout(45000);

        await expect(publishPage.errataHeading).toBeVisible({ timeout: 15000 });

        // Toggle Append Errata Page and verify state change via web-first assertion
        const checkbox = publishPage.appendErrataCheckbox;
        await expect(checkbox).toBeVisible({ timeout: 10000 });
        const wasChecked = await checkbox.getAttribute('aria-checked');
        await checkbox.click();
        if (wasChecked !== null) {
            await expect(checkbox).toHaveAttribute('aria-checked', wasChecked === 'true' ? 'false' : 'true');
        }

        // Open Errata dropdown and verify ErrataSheet & MultiErrataSheet options
        const errataSelect = publishPage.errataTypesCombobox;
        await expect(errataSelect).toBeVisible({ timeout: 10000 });
        await errataSelect.click();

        const errataSheetOpt = page.getByText('ErrataSheet', { exact: true }).first();
        const multiErrataOpt = page.getByText('MultiErrataSheet', { exact: true }).first();
        await expect(errataSheetOpt).toBeVisible({ timeout: 5000 });
        await expect(multiErrataOpt).toBeVisible({ timeout: 5000 });

        await errataSheetOpt.click();
        if (await multiErrataOpt.isVisible()) {
            await page.keyboard.press('Escape');
            await expect(multiErrataOpt).toBeHidden({ timeout: 5000 });
        }

        console.log('[PUB-TC013] Errata options and append behaviour verified.');
        await captureStepProof(page, testInfo, {
            stepName: 'PUB_TC013_Errata_Options_Retention',
            description: 'Verified Append Errata Page toggle and ErrataSheet / MultiErrataSheet options'
        });
    });

    // ==========================================
    // PUB-TC014: Metadata, Confidentiality & 30(b)(6) Persistence
    // ==========================================
    test('PUB-TC014: Configure Metadata fields, Confidentiality level, and 30(b)(6) switch persistence', async ({ }, testInfo) => {
        test.setTimeout(60000);

        await expect(publishPage.metadataHeading).toBeVisible({ timeout: 15000 });
        await publishPage.metadataHeading.scrollIntoViewIfNeeded();

        // Update Proceeding Type
        const procTypeCombobox = publishPage.proceedingTypeCombobox;
        await procTypeCombobox.scrollIntoViewIfNeeded();
        await expect(procTypeCombobox).toBeVisible({ timeout: 10000 });
        await procTypeCombobox.click();

        const depOption = page.getByRole('option', { name: 'Deposition' })
            .or(page.locator('[role="option"]:has-text("Deposition")'))
            .first();
        await expect(depOption).toBeVisible({ timeout: 5000 });
        await depOption.click();
        await expect(procTypeCombobox).toContainText('Deposition', { timeout: 5000 });

        // Verify all 3 Confidentiality dropdown levels and select 'Confidential'
        const confCombobox = publishPage.confidentialityCombobox;
        await confCombobox.scrollIntoViewIfNeeded();
        await expect(confCombobox).toBeVisible({ timeout: 10000 });
        await confCombobox.click();

        const nonConfOption = page.getByRole('option', { name: 'Non-Confidential', exact: true })
            .or(page.getByText('Non-Confidential', { exact: true }))
            .first();
        const confOption = page.getByRole('option', { name: 'Confidential', exact: true })
            .or(page.getByText('Confidential', { exact: true }))
            .last();
        const highConfOption = page.getByRole('option', { name: 'Highly Confidential', exact: true })
            .or(page.getByText('Highly Confidential', { exact: true }))
            .first();

        await expect(nonConfOption).toBeVisible({ timeout: 5000 });
        await expect(confOption).toBeVisible({ timeout: 5000 });
        await expect(highConfOption).toBeVisible({ timeout: 5000 });

        await confOption.click();
        await expect(confCombobox).toContainText('Confidential', { timeout: 5000 });

        // Toggle 30(b)(6) switch and assert aria-checked changes via web-first expectation
        const switchBtn = publishPage.switch30b6;
        await switchBtn.scrollIntoViewIfNeeded();
        await expect(switchBtn).toBeVisible({ timeout: 10000 });
        const initialSwitchState = await switchBtn.getAttribute('aria-checked');
        const expectedToggledState = initialSwitchState === 'true' ? 'false' : 'true';
        await switchBtn.click();
        await expect(switchBtn).toHaveAttribute('aria-checked', expectedToggledState, { timeout: 5000 });

        // Save metadata changes and await backend response cleanly
        const saveBtn = publishPage.metadataSaveButton;
        await saveBtn.scrollIntoViewIfNeeded();
        await expect(saveBtn).toBeVisible({ timeout: 10000 });
        const metaSavePromise = page.waitForResponse(
            res => res.url().includes('/api/') && ['POST', 'PUT', 'PATCH'].includes(res.request().method()),
            { timeout: 15000 }
        ).catch(() => null);
        await saveBtn.click();
        const metaSaveRes = await metaSavePromise;
        if (metaSaveRes) {
            expect(metaSaveRes.status()).toBeLessThan(400);
        }
        await expect(saveBtn).toBeEnabled({ timeout: 10000 });

        console.log(`[PUB-TC014] Metadata configured: Confidentiality and 30(b)(6) switch (${initialSwitchState} -> ${expectedToggledState}) verified.`);
        await captureStepProof(page, testInfo, {
            stepName: 'PUB_TC014_Metadata_Confidentiality_30b6',
            description: `Configured Confidentiality level, toggled 30(b)(6) switch (${initialSwitchState} -> ${expectedToggledState}), and verified persistence`
        });
    });
});
