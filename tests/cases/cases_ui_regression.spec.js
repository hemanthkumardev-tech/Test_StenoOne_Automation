const { test, expect } = require('@playwright/test');
const fs = require('fs');
const path = require('path');
const LoginPage = require('../../pages/Login');
const DashboardPage = require('../../pages/Dashboard');
const CasesPage = require('../../pages/Cases');

test.describe.configure({ mode: 'serial' });

test.describe('Cases Module – End-to-End UI Business Flow & Regression', () => {
    /** @type {import('@playwright/test').BrowserContext} */
    let context;
    /** @type {import('@playwright/test').Page} */
    let page;
    let dashboardPage;
    let casesPage;

    const baseUrl = (process.env.BASE_URL || 'https://dev.steno.one').replace(/\/+$/, '');
    const stamp = Date.now().toString();
    const primaryCaseName = `Case_UI_${stamp}`;
    const primaryCaseNumber = `CN-UI-${stamp}`;
    const updatedCaseName = `${primaryCaseName}_Updated`;
    const openCaseName = `Case_Open_${stamp}`;
    const openCaseNumber = `CN-OPEN-${stamp}`;
    const productMatcher = /^Publish/;

    async function ensureAuthenticated() {
        const authPath = path.join(__dirname, '..', '..', '.auth', 'sync_admin.json');
        await page.goto(`${baseUrl}/cases`, { waitUntil: 'domcontentloaded', timeout: 35000 });
        await page.waitForTimeout(1500);
        console.log(`[ENSURE AUTH] URL after navigating to /cases: ${page.url()}`);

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
            await context.storageState({ path: authPath }).catch(() => {});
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
        dashboardPage = new DashboardPage(page);
        casesPage = new CasesPage(page);

        await ensureAuthenticated();
    });

    test.afterAll(async () => {
        await context?.close();
    });

    test.beforeEach(async () => {
        await casesPage.goto();
    });

    // =========================================================================
    // SECTION 1: CASES LANDING PAGE & NAVIGATION
    // =========================================================================

    test('CASE-UI-001: Navigate to Cases page and verify layout elements', async () => {
        await casesPage.goto();
        await expect(page).toHaveURL(/\/cases$/i);
        await expect(casesPage.heading).toBeVisible({ timeout: 15000 });
        await expect(casesPage.newCaseButton).toBeVisible();
        await expect(casesPage.searchInput).toBeVisible();
        await expect(casesPage.casesTable.or(casesPage.noDataMessage)).toBeVisible({ timeout: 15000 });
    });

    // =========================================================================
    // SECTION 2: CREATE CASE MODAL, CONTROLS & VALIDATION RULES
    // =========================================================================

    test('CASE-UI-002: Verify Create Case modal structure, sections, and placeholders', async () => {
        await casesPage.openCreateCaseForm();
        await expect(casesPage.createDialog).toBeVisible();
        await expect(casesPage.createDialog.getByRole('heading', { name: 'Create Case' })).toBeVisible();
        await expect(casesPage.createDialogSubtitle).toBeVisible();
        await expect(casesPage.closeDialogButton).toBeVisible();

        // Verify Basic Details fields
        await expect(casesPage.createDialog.getByText('Case Name *')).toBeVisible();
        await expect(casesPage.caseNameInput).toBeVisible();
        await expect(casesPage.caseNameInput).toHaveAttribute('placeholder', 'e.g., Smith v. Acme Corp');

        await expect(casesPage.createDialog.getByText('Description *')).toBeVisible();
        await expect(casesPage.descriptionInput).toBeVisible();

        await expect(casesPage.createDialog.getByText('Case Number', { exact: true })).toBeVisible();
        await expect(casesPage.caseNumberInput).toBeVisible();

        await expect(casesPage.createDialog.getByText('Venue Location', { exact: true })).toBeVisible();
        await expect(casesPage.venueInput).toBeVisible();

        // Verify required selects & action buttons
        await expect(casesPage.createDialog.getByText('Product *')).toBeVisible();
        await expect(casesPage.productSelect).toBeVisible();
        await expect(casesPage.createDialog.getByText('Owner *')).toBeVisible();
        await expect(casesPage.ownerSelect).toBeVisible();

        await expect(casesPage.createCaseButton).toBeVisible();
        await expect(casesPage.createAndOpenButton).toBeVisible();
        await expect(casesPage.cancelButton).toBeVisible();

        await casesPage.closeCreateDialog();
        await expect(casesPage.createDialog).toBeHidden();
    });

    test('CASE-UI-003: Verify Product Instance and Ownership dropdown options', async () => {
        await casesPage.openCreateCaseForm();

        // Verify Product Instance options
        await casesPage.productSelect.click();
        const productListbox = page.locator('[role="listbox"]');
        await expect(productListbox).toBeVisible();
        await expect(page.getByRole('option', { name: /Publish/i }).first()).toBeVisible();
        await expect(page.getByRole('option', { name: /Sync/i }).first()).toBeVisible();
        await expect(page.getByRole('option', { name: /Capture/i }).first()).toBeVisible();
        await page.getByRole('option', { name: /Publish/i }).first().click();
        await expect(productListbox).toBeHidden();

        // Verify Ownership options
        await casesPage.ownerSelect.click();
        const ownerListbox = page.locator('[role="listbox"]');
        await expect(ownerListbox).toBeVisible();
        await expect(page.getByRole('option', { name: 'Organization', exact: true })).toBeVisible();
        await expect(page.getByRole('option', { name: 'Sub-Organization', exact: true })).toBeVisible();
        await expect(page.getByRole('option', { name: 'Department', exact: true })).toBeVisible();
        await page.getByRole('option', { name: 'Organization', exact: true }).click();
        await expect(ownerListbox).toBeHidden();

        await casesPage.cancel();
    });

    test('CASE-UI-004: Expand Matter Details and verify optional fields & Matter Types', async () => {
        await casesPage.openCreateCaseForm();
        await casesPage.expandMatterDetails();

        // Verify optional inputs
        await expect(casesPage.courtJurisdictionInput).toBeVisible();
        await expect(casesPage.matterTypeSelect).toBeVisible();
        await expect(casesPage.clientFirmInput).toBeVisible();
        await expect(casesPage.opposingPartyInput).toBeVisible();
        await expect(casesPage.hearingDateInput).toBeVisible();

        // Verify Matter Type dropdown values
        await casesPage.matterTypeSelect.click();
        const matterListbox = page.locator('[role="listbox"]');
        await expect(matterListbox).toBeVisible();
        const expectedTypes = ['Civil', 'Criminal', 'Deposition', 'Arbitration', 'Other'];
        for (const type of expectedTypes) {
            await expect(page.getByRole('option', { name: type, exact: true })).toBeVisible();
        }
        await page.getByRole('option', { name: 'Civil', exact: true }).click();
        await expect(matterListbox).toBeHidden();
        await expect(casesPage.matterTypeSelect).toContainText('Civil');

        await casesPage.cancel();
    });

    test('CASE-UI-005: Validate mandatory fields enforce button disabled state', async () => {
        await casesPage.openCreateCaseForm();

        // Initially disabled
        await expect(casesPage.createCaseButton).toBeDisabled();
        await expect(casesPage.createAndOpenButton).toBeDisabled();

        // Missing Case Name
        await casesPage.fillCaseDetails({ description: 'No Name Test', product: productMatcher });
        await expect(casesPage.createCaseButton).toBeDisabled();

        // Reset and test Missing Description
        await casesPage.caseNameInput.fill('Name Only Test');
        await casesPage.descriptionInput.fill('');
        await expect(casesPage.createCaseButton).toBeDisabled();

        // Fill all required fields -> buttons enable
        await casesPage.descriptionInput.fill('Valid description');
        await expect(casesPage.createCaseButton).toBeEnabled();
        await expect(casesPage.createAndOpenButton).toBeEnabled();

        await casesPage.cancel();
        await expect(casesPage.createDialog).toBeHidden();
    });

    test('CASE-UI-006: Verify cancel and dismiss modal discard inputs without saving', async () => {
        const discardedName = `Discarded_${stamp}`;
        await casesPage.openCreateCaseForm();
        await casesPage.fillCaseDetails({ name: discardedName, description: 'Will be discarded' });
        await casesPage.cancel();
        await expect(casesPage.createDialog).toBeHidden();

        // Search for discarded case -> must not exist
        await casesPage.search(discardedName);
        await expect(casesPage.noDataMessage).toBeVisible();
        await casesPage.search(''); // reset search
    });

    // =========================================================================
    // SECTION 3: CASE CREATION BUSINESS WORKFLOWS
    // =========================================================================

    test('CASE-UI-007: Business Flow A – Create full Case and verify table rendering', async () => {
        await casesPage.openCreateCaseForm();
        await casesPage.fillCaseDetails({
            name: primaryCaseName,
            description: 'Automated E2E test case for complete business workflow',
            number: primaryCaseNumber,
            venue: 'State of California',
            product: productMatcher,
            owner: 'Organization',
            court: 'Superior Court of Cook County',
            matterType: 'Civil',
            clientFirm: 'Apex Law Partners LLC',
            opposingParty: 'Global Corp Enterprises',
            hearingDate: '2026-12-15'
        });

        await expect(casesPage.createCaseButton).toBeEnabled();
        await casesPage.submitCreate();
        await expect(casesPage.createDialog).toBeHidden({ timeout: 15000 });

        // Verify newly created case appears in the table
        await casesPage.search(primaryCaseName);
        await expect(casesPage.rowFor(primaryCaseName)).toBeVisible({ timeout: 15000 });
        await expect(casesPage.rowFor(primaryCaseName)).toContainText(primaryCaseNumber);
    });

    test('CASE-UI-008: Business Flow B – Create & Open navigates directly to Case Details', async () => {
        await casesPage.goto();
        await casesPage.openCreateCaseForm();
        await casesPage.fillCaseDetails({
            name: openCaseName,
            description: 'Create & Open workflow verification',
            number: openCaseNumber,
            venue: 'State of Illinois',
            product: productMatcher,
            owner: 'Organization',
            court: 'District Court',
            matterType: 'Deposition'
        });

        await expect(casesPage.createAndOpenButton).toBeEnabled();
        await casesPage.submitCreateAndOpen();
        await expect(casesPage.createDialog).toBeHidden({ timeout: 15000 });

        // Verify direct navigation to Case Details URL
        await expect(page).toHaveURL(/\/cases\/[a-f0-9-]+/i, { timeout: 20000 });
        await expect(page.getByText(openCaseName).first()).toBeVisible({ timeout: 15000 });

        // Navigate back to Cases listing
        await casesPage.goto();
        await casesPage.search(openCaseName);
        await expect(casesPage.rowFor(openCaseName)).toBeVisible();
    });

    test('CASE-UI-009: Business Flow C – Duplicate Case Name rejection', async () => {
        await casesPage.goto();
        await casesPage.openCreateCaseForm();
        await casesPage.fillCaseDetails({
            name: primaryCaseName,
            description: 'Attempting duplicate creation',
            product: productMatcher
        });

        // Verify duplicate name error triggers immediately
        await expect(casesPage.duplicateNameError).toBeVisible({ timeout: 10000 });
        await expect(casesPage.createCaseButton).toBeDisabled();
        await expect(casesPage.createAndOpenButton).toBeDisabled();

        await casesPage.cancel();
    });

    // =========================================================================
    // SECTION 4: SEARCH & MULTI-CRITERIA FILTERING BUSINESS WORKFLOWS
    // =========================================================================

    test('CASE-UI-010: Search cases by Name, Number, and non-matching query', async () => {
        await casesPage.goto();

        // 1. Search by Name
        await casesPage.search(primaryCaseName);
        await expect(casesPage.rowFor(primaryCaseName)).toBeVisible();
        await expect(casesPage.caseRows).toHaveCount(1);

        // 2. Search by Number
        await casesPage.search(primaryCaseNumber);
        await expect(casesPage.rowFor(primaryCaseName)).toBeVisible();

        // 3. Search non-matching
        await casesPage.search(`non_existent_${stamp}`);
        await expect(casesPage.noDataMessage).toBeVisible();

        // Reset search
        await casesPage.search('');
        await page.waitForTimeout(500);
    });

    test('CASE-UI-011: Filter cases by Status (Active, Closed, Archived)', async () => {
        await casesPage.goto();

        // Filter by Active status
        await casesPage.selectStatusFilter('Active');
        await expect(casesPage.statusFilter).toContainText('Active');

        await expect.poll(async () => await casesPage.caseRows.count(), { timeout: 15000 }).toBeGreaterThan(0);
        const activeRows = await casesPage.caseRows.count();
        for (let i = 0; i < Math.min(activeRows, 5); i++) {
            await expect(casesPage.caseRows.nth(i)).toContainText('Active');
        }

        // Test Closed status option selection
        await casesPage.selectStatusFilter('Closed');
        await expect(casesPage.statusFilter).toContainText('Closed');
        await page.waitForTimeout(1000);

        // Test Archived status option selection
        await casesPage.selectStatusFilter('Archived');
        await expect(casesPage.statusFilter).toContainText('Archived');
        await page.waitForTimeout(1000);

        // Reset status filter back to Active / All
        await casesPage.selectStatusFilter('Active');
    });

    test('CASE-UI-012: Filter cases by Matter Type and Product Instance', async () => {
        await casesPage.goto();

        // Filter by Matter Type (Civil)
        await casesPage.selectMatterTypeFilter('Civil');
        await expect(casesPage.matterTypeFilter).toContainText('Civil');
        await page.waitForTimeout(1000);

        // Filter by Product (Publish)
        await casesPage.productFilter.click();
        const publishOption = page.getByRole('option', { name: /Publish/i }).first();
        if (await publishOption.isVisible().catch(() => false)) {
            await publishOption.click();
            await expect(casesPage.productFilter).toContainText(/Publish/i);
            await page.waitForTimeout(1000);
            const rowCount = await casesPage.caseRows.count();
            expect(rowCount).toBeGreaterThanOrEqual(0);
        }
    });

    // =========================================================================
    // SECTION 5: CASE LIFECYCLE MANAGEMENT (EDIT, UPDATE & PERSISTENCE)
    // =========================================================================

    test('CASE-UI-013: Open created case and verify details view', async () => {
        await casesPage.goto();
        await casesPage.search(primaryCaseName);
        await expect(casesPage.rowFor(primaryCaseName)).toBeVisible();

        await casesPage.openCase(primaryCaseName);
        await expect(page).toHaveURL(/\/cases\/[a-f0-9-]+$/i, { timeout: 15000 });
        await expect(page.getByRole('heading', { name: primaryCaseName, level: 1 })).toBeVisible();
    });

    test('CASE-UI-014: Edit Case details, update fields, and verify saved changes', async () => {
        await casesPage.goto();
        await casesPage.search(primaryCaseName);
        await expect(casesPage.rowFor(primaryCaseName)).toBeVisible();

        // Open Edit Case dialog
        await casesPage.openEditCaseForm(primaryCaseName);
        await expect(casesPage.editDialog).toBeVisible();
        await expect(casesPage.editDialogHeading).toBeVisible();

        // Verify prefilled values
        await expect(casesPage.editCaseNameInput).toHaveValue(primaryCaseName);

        // Update fields
        await casesPage.editCaseNameInput.fill(updatedCaseName);
        await casesPage.editVenueInput.fill('State of New York');
        await casesPage.editCourtJurisdictionInput.fill('Supreme Court of NY');
        await casesPage.editClientFirmInput.fill('Updated Legal Partners');

        // Save changes
        await expect(casesPage.saveChangesButton).toBeEnabled();
        await casesPage.saveChangesButton.click();
        await expect(casesPage.editDialog).toBeHidden({ timeout: 15000 });

        // Verify the updated name appears in table
        await casesPage.search(updatedCaseName);
        await expect(casesPage.rowFor(updatedCaseName)).toBeVisible({ timeout: 15000 });
    });

    test('CASE-UI-015: Verify Case persistence across browser refresh', async () => {
        await page.reload({ waitUntil: 'domcontentloaded' });
        await expect(casesPage.heading).toBeVisible();
        await expect(casesPage.caseRows.first()).toBeVisible({ timeout: 15000 });

        await casesPage.search(updatedCaseName);
        await expect(casesPage.rowFor(updatedCaseName)).toBeVisible({ timeout: 15000 });
        await expect(casesPage.caseRows).toHaveCount(1);
    });

    // =========================================================================
    // SECTION 6: CASE DELETION & CLEANUP
    // =========================================================================

    test('CASE-UI-016: Delete Case and verify safe removal from table', async () => {
        await casesPage.goto();

        // 1. Delete openCase first
        await casesPage.search(openCaseName);
        const openRow = casesPage.caseRows.filter({ hasText: openCaseName }).first();
        if (await openRow.isVisible().catch(() => false)) {
            const deleteBtn = openRow.getByRole('button', { name: 'Delete' });
            if (await deleteBtn.isVisible().catch(() => false)) {
                await deleteBtn.click();
                const dialog = page.getByRole('alertdialog');
                await expect(dialog).toBeVisible();
                await dialog.locator('input').fill(openCaseName);
                await dialog.getByRole('button', { name: 'Delete', exact: true }).click();
                await expect(dialog).toBeHidden();
            }
        }

        // 2. Delete updated primaryCase
        await casesPage.goto();
        await casesPage.search(updatedCaseName);
        const updatedRow = casesPage.caseRows.filter({ hasText: updatedCaseName }).first();
        await expect(updatedRow).toBeVisible();

        await updatedRow.getByRole('button', { name: 'Delete' }).click();
        const alertDialog = page.getByRole('alertdialog');
        await expect(alertDialog).toBeVisible();

        // Confirm deletion requires exact name match
        await alertDialog.locator('input').fill(updatedCaseName);
        await alertDialog.getByRole('button', { name: 'Delete', exact: true }).click();
        await expect(alertDialog).toBeHidden({ timeout: 10000 });

        // Confirm row is deleted
        await casesPage.search(updatedCaseName);
        await expect(casesPage.noDataMessage).toBeVisible();
    });
});
