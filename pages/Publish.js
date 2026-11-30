class PublishPage {
    /**
     * @param {import('@playwright/test').Page} page
     */
    constructor(page) {
        this.page = page;

        // ==========================================
        // 1. TOP HEADER & GENERAL NAVIGATION
        // ==========================================
        this.backButton = page.locator('button:has(svg.lucide-chevron-left), button:has-text("<")').first();
        this.headerCaseTitle = page.locator('header, div.sticky').locator('h1, span.font-semibold, div.font-bold').first();
        this.depositionSubtitle = page.getByText(/Job #.*Deposition.*pages/i);
        this.duplicateJobButton = page.getByRole('button', { name: /Duplicate Job/i });

        // Tab Navigation Bar
        this.tabList = page.locator('[role="tablist"]');
        this.transcriptTab = page.locator('[role="tablist"] button[role="tab"], button[role="tab"]').filter({ hasText: /^Transcript$/i }).first();
        this.signaturesTab = page.locator('[role="tablist"] button[role="tab"], button[role="tab"]').filter({ hasText: /Signatures/i }).first();
        this.exhibitsTab = page.locator('[role="tablist"] button[role="tab"], button[role="tab"]').filter({ hasText: /^Exhibits$/i }).first();
        this.bookmarksTab = page.locator('[role="tablist"] button[role="tab"], button[role="tab"]').filter({ hasText: /^Bookmarks$/i }).first();
        this.outputTab = page.locator('[role="tablist"] button[role="tab"], button[role="tab"]').filter({ hasText: /^Output$/i }).first();

        // ==========================================
        // 2. TAB 1: TRANSCRIPT SECTION
        // ==========================================
        // File Info Card
        this.fileInfoHeading = page.getByText('File Info', { exact: true });
        this.editTranscriptButton = page.getByRole('button', { name: 'Edit transcript' });
        this.addFilesButton = page.getByRole('button', { name: 'Add Files' });
        this.fileInfoSaveButton = page.locator('div:has-text("File Info") button:has-text("Save")').first();
        this.transcriptsDropdown = page.locator('div:has-text("File Info") button[role="combobox"]').or(page.getByRole('combobox').filter({ hasText: /\.mdb|\.txt/i })).first();

        // Transcript Editor Modal / Screen
        this.transcriptEditorHeading = page.getByRole('heading', { name: 'Transcript Editor' }).or(page.getByText('Transcript Editor', { exact: true })).first();
        this.findReplaceButton = page.getByRole('button', { name: /Find \/ Replace/i }).first();
        this.repaginateButton = page.getByRole('button', { name: 'Repaginate', exact: true }).first();
        this.editorSaveButton = page.getByRole('button', { name: 'Save', exact: true }).filter({ hasText: 'Save' }).first();
        this.editorCancelButton = page.getByRole('button', { name: 'Cancel', exact: true }).filter({ visible: true }).first();

        // Find / Replace Dialog
        this.findReplaceDialog = page.getByRole('dialog', { name: /Find \/ Replace/i }).or(page.locator('div[role="dialog"]:has-text("Find / Replace")')).first();
        this.findWhatInput = page.getByRole('dialog').getByRole('textbox', { name: 'Find what' }).or(page.getByLabel('Find what')).first();
        this.replaceWithInput = page.getByRole('dialog').getByRole('textbox', { name: 'Replace with' }).or(page.getByLabel('Replace with')).first();
        this.findNextButton = page.getByRole('dialog').getByRole('button', { name: 'Find Next' }).first();
        this.replaceButton = page.getByRole('dialog').getByRole('button', { name: 'Replace', exact: true }).first();
        this.replaceAllButton = page.getByRole('dialog').getByRole('button', { name: 'Replace All' }).first();
        this.closeFindReplaceButton = page.getByRole('dialog').getByRole('button', { name: 'Close' }).or(page.getByRole('dialog').getByRole('button', { name: 'Cancel' })).first();

        // Legacy / fallback search input aliases
        this.findInput = this.findWhatInput;
        this.replaceInput = this.replaceWithInput;
        this.replaceSubmitButton = this.replaceButton;
        this.replaceAllSubmitButton = this.replaceAllButton;

        // Transcript Editor Textarea (HTML <textarea>)
        this.editorTextArea = page.locator('textarea').first();

        // Add Files Modal
        this.addFilesDialog = page.getByRole('dialog').filter({ hasText: /Add Files|Upload/i }).first();
        this.transcriptFileInput = page.locator('input[type="file"]').first();

        // Errata Card
        this.errataHeading = page.getByRole('heading', { name: /Errata/i }).or(page.getByText('Errata', { exact: true })).first();
        this.appendErrataCheckbox = page.getByRole('checkbox', { name: /Append Errata Page/i })
            .or(page.locator('button[role="checkbox"], input[type="checkbox"], label:has-text("Append Errata Page")')).first();
        this.errataTypesCombobox = page.getByRole('button', { name: /Select errata types|selected/i })
            .or(page.locator('button:has-text("Select errata types")')).first();
        this.errataAddItemButton = page.getByRole('button', { name: /Add Item/i });
        this.errataSaveButton = page.locator('div:has-text("Errata") button:has-text("Save")').first();

        // Metadata Card & Detailed Fields
        this.metadataHeading = page.getByText('Metadata', { exact: true });
        this.jobTitleInput = page.locator('div:has-text("Job Title") input').or(page.getByLabel(/Job Title/i)).first();
        this.jobReferencesInput = page.locator('div:has-text("Job References") input').or(page.getByLabel(/Job References/i)).first();
        this.caseNameInput = page.locator('div:has-text("Case Name") input').or(page.getByLabel(/Case Name/i)).first();
        this.caseNumberInput = page.locator('div:has-text("Case #") input').or(page.getByLabel(/Case #/i)).first();
        this.appealNumberInput = page.locator('div:has-text("Appeal #") input').or(page.getByLabel(/Appeal #/i)).first();
        this.witnessFirstnameInput = page.locator('div:has-text("Witness Firstname") input').or(page.getByLabel(/Witness Firstname/i)).first();
        this.witnessLastnameInput = page.locator('div:has-text("Witness Lastname") input').or(page.getByLabel(/Witness Lastname/i)).first();
        this.dateTakenInput = page.locator('div:has-text("Date Taken") input').or(page.getByLabel(/Date Taken/i)).first();
        this.endDateInput = page.locator('div:has-text("End Date") input').or(page.getByLabel(/End Date/i)).first();
        this.volumeInput = page.locator('div:has-text("Volume") input').or(page.getByLabel(/Volume/i)).first();
        this.blockInput = page.locator('div:has-text("Block") input').or(page.getByLabel(/Block/i)).first();
        this.docketNumberInput = page.getByLabel(/Docket Number/i).or(page.locator('input[name="docketNumber"], input[placeholder*="Docket"]')).first();
        this.deponentInput = page.getByLabel(/Deponent/i).or(page.locator('input[name="deponent"], input[placeholder*="Deponent"]')).first();
        this.takenByInput = page.getByLabel(/Taken By/i).or(page.locator('input[name="takenBy"]')).first();
        this.proceedingTypeCombobox = page.locator('div').filter({ hasText: /^Proceeding Type$/ }).locator('..').locator('button[role="combobox"]').first()
            .or(page.locator('div:has-text("Proceeding Type") button[role="combobox"]')).first();
        this.confidentialityCombobox = page.getByRole('button', { name: /Select confidentiality|Non-Confidential|Confidential/i }).first()
            .or(page.locator('button:has-text("Select confidentiality")')).first();
        this.switch30b6 = page.locator('div').filter({ hasText: /30\(b\)\(6\)/ }).getByRole('switch').first()
            .or(page.getByRole('switch').first());
        this.metadataSaveButton = page.locator('div:has-text("Metadata") button:has-text("Save")').first()
            .or(page.locator('div:has-text("File Info") button:has-text("Save")')).first();

        // ==========================================
        // 3. TAB 2: SIGNATURES & STAMPS SECTION
        // ==========================================
        // Stamp Configuration Card
        this.stampConfigHeading = page.getByRole('heading', { name: /Stamp Configuration/i }).or(page.getByText('Stamp Configuration', { exact: true })).first();
        this.uploadStampButton = page.getByRole('button', { name: 'Upload Stamp' }).first();
        this.getExistingStampsButton = page.getByRole('button', { name: 'Get Existing Stamps' }).first();
        this.selectedStampCard = page.locator('div:has-text("Selected stamp")').first();
        this.stampPlaceButton = page.locator('button[title*="stamp"]').or(page.locator('button:has-text("Place")').first()).first();
        this.stampRemoveButton = page.locator('div:has-text("Selected stamp") button:has-text("Remove")').or(page.locator('button:has-text("Remove")').first()).first();
        this.stampSaveButton = page.locator('div').filter({ has: page.getByRole('heading', { name: /Stamp Configuration/i }) }).getByRole('button', { name: 'Save', exact: true }).first();
        this.existingStampsDialog = page.getByRole('dialog');

        // Graphic Signatures Card
        this.graphicSignaturesHeading = page.getByRole('heading', { name: /Graphic Signatures/i }).or(page.getByText('Graphic Signatures', { exact: true })).first();
        this.signatureCreateButton = page.getByRole('button', { name: 'Signature Create' }).first();
        this.uploadSignatureButton = page.getByRole('button', { name: 'Upload Signature' }).first();
        this.getExistingSignaturesButton = page.getByRole('button', { name: 'Get Existing Signatures' }).first();
        this.placementRegionSwitch = page.locator('div:has-text("Placement region") button[role="switch"]').first();
        this.signaturePlaceButton = page.locator('button[title*="signature"]').first();
        this.signatureRemoveButton = page.locator('div:has-text("Graphic Signatures") button:has-text("Remove")').or(page.locator('button:has-text("Remove")').nth(1)).first();
        this.signatureSaveButton = page.locator('div').filter({ has: page.getByRole('heading', { name: /Graphic Signatures/i }) }).getByRole('button', { name: 'Save', exact: true }).first();

        // Notary Card
        this.notaryHeading = page.getByRole('heading', { name: /Notary/i }).or(page.getByText('Notary', { exact: true })).first();
        this.uploadNotaryButton = page.getByRole('button', { name: 'Upload Notary' }).first();
        this.getExistingNotaryButton = page.getByRole('button', { name: 'Get Existing Notary' }).first();
        this.notaryPlaceButton = page.locator('button[title*="notary"]').first();
        this.notaryRemoveButton = page.locator('div:has-text("Notary") button:has-text("Remove")').or(page.locator('button:has-text("Remove")').last()).first();
        this.notarySaveButton = page.locator('div').filter({ has: page.getByRole('heading', { name: /Notary/i }) }).getByRole('button', { name: 'Save', exact: true }).first();

        // Witness Photo Card
        this.witnessPhotoHeading = page.getByRole('heading', { name: /Witness Photo/i }).or(page.getByText('Witness Photo', { exact: true })).first();
        this.uploadWitnessPhotoButton = page.getByRole('button', { name: 'Upload Witness Photo' }).first();
        this.getExistingWitnessPhotosButton = page.getByRole('button', { name: 'Get Existing Witness Photos' }).first();
        this.witnessPhotoSaveButton = page.locator('div').filter({ has: page.getByRole('heading', { name: /Witness Photo/i }) }).getByRole('button', { name: 'Save', exact: true }).first();

        // Digital Signature Card
        this.digitalSignatureHeading = page.getByRole('heading', { name: /Digital Signature/i }).or(page.getByText('Digital Signature', { exact: true })).first();
        this.useDigitalSignatureSwitch = page.getByRole('switch', { name: /Digital Signature/i }).or(page.locator('#use-default-digital-signature, button[role="switch"]').last()).first();
        this.uploadCertificateButton = page.getByRole('button', { name: 'Upload Certificate' }).first();
        this.getExistingCertificatesButton = page.getByRole('button', { name: 'Get Existing Certificates' }).first();
        this.certificateSaveButton = page.locator('div').filter({ has: page.getByRole('heading', { name: /Digital Signature/i }) }).getByRole('button', { name: 'Save', exact: true }).first();

        // ==========================================
        // 4. TAB 3: EXHIBITS SECTION
        // ==========================================
        this.exhibitTreeHeading = page.getByRole('heading', { name: /Exhibit Tree/i }).or(page.getByText('Exhibit Tree', { exact: true }));
        this.documentsCountBadge = page.getByText(/\d+\s+DOCUMENTS/i);
        this.addExhibitButton = page.getByRole('button', { name: /Add Exhibit/i });
        this.addExhibitDialog = page.getByRole('dialog');
        this.exhibitDropzone = this.addExhibitDialog.getByText(/Click to select one or more exhibit files/i);
        this.uploadExhibitsSubmit = this.addExhibitDialog.getByRole('button', { name: 'Upload Exhibits' });
        this.closeExhibitDialogButton = this.addExhibitDialog.getByRole('button', { name: 'Close' }).first();

        // Exhibit Linking Toolbar
        this.targetExhibitCombobox = page.getByRole('combobox').filter({ hasText: /Choose exhibit|Exhibit/i }).or(page.locator('div:has-text("Exhibit Linking") button[role="combobox"]')).first();
        this.manualLinkButton = page.getByRole('button', { name: 'Manual Link', exact: true });
        this.manualLinkAllButton = page.getByRole('button', { name: 'Manual Link All', exact: true });

        // Exhibit Tree Items & Toggles
        this.allExhibitsFolder = page.locator('div').filter({ has: page.locator('span:has-text("All Exhibits")') }).first();
        this.showStandardSwitch = page.locator('div:has-text("Show Standard") button[role="switch"]').first();
        this.useStandardSwitch = page.locator('div:has-text("Use Standard") button[role="switch"]').first();

        // ==========================================
        // 5. TAB 4: BOOKMARKS SECTION
        // ==========================================
        this.bookmarksTabPanel = page.getByRole('tabpanel', { name: 'Bookmarks' });
        this.transcriptsBookmarkSubTab = page.getByRole('tab', { name: 'Transcripts', exact: true }).first();
        this.sessionsBookmarkSubTab = page.getByRole('tab', { name: 'Sessions', exact: true }).first();
        this.examinationsBookmarkSubTab = page.getByRole('tab', { name: 'Examinations', exact: true }).first();
        this.exhibitsBookmarkSubTab = page.getByRole('tab', { name: 'Exhibits', exact: true }).last();

        this.sessionsBookmarksHeading = page.getByRole('heading', { name: 'Sessions Bookmarks' }).or(page.getByText('Sessions Bookmarks', { exact: true })).first();
        this.examinationsBookmarksHeading = page.getByRole('heading', { name: 'Examinations Bookmarks' }).or(page.getByText('Examinations Bookmarks', { exact: true })).first();
        this.exhibitsBookmarksHeading = page.getByRole('heading', { name: 'Exhibits Bookmarks' }).or(page.getByText('Exhibits Bookmarks', { exact: true })).first();

        // Sub-tab: Transcripts
        this.repaginateSetLabel = page.locator('label[for="bookmark-repaginate"]');
        this.repaginateSetCheckbox = page.getByRole('checkbox', { name: 'Repaginate Set' }).first();
        this.confirmRepaginateDialog = page.getByRole('dialog').filter({ hasText: 'Confirm repaginate set' });
        this.firstPageNumberInput = this.confirmRepaginateDialog.locator('input');
        this.repaginateConfirmOkButton = this.confirmRepaginateDialog.getByRole('button', { name: 'OK' });
        this.repaginateConfirmCancelButton = this.confirmRepaginateDialog.getByRole('button', { name: 'Cancel' });
        this.consolidateSetCheckbox = page.getByRole('checkbox', { name: 'Consolidate Set' }).first();
        this.bookmarkAddButton = page.locator('div[role="tabpanel"]').getByRole('button', { name: 'Add', exact: true }).or(page.getByRole('button', { name: /\+ Add|Add/i })).first();
        this.bookmarkDeleteButton = page.locator('div[role="tabpanel"]').getByRole('button', { name: 'Delete', exact: true });
        this.bookmarkSaveButton = page.locator('div[role="tabpanel"]').getByRole('button', { name: 'Save', exact: true });

        // Sub-tab: Sessions
        this.addRootSessionButton = page.getByRole('button', { name: /Add Root/i });

        // Sub-tab: Examinations
        this.addWitnessButton = page.locator('div:has-text("Examinations") button:has-text("Add")').or(page.getByRole('button', { name: /Add/i }));
        this.totalExaminationsText = page.getByText(/Total examinations:\s*\d+/i);

        // Sub-tab: Exhibits
        this.totalExhibitsText = page.getByText(/Total exhibits:\s*\d+/i);

        // ==========================================
        // 6. TAB 5: OUTPUT SECTION
        // ==========================================
        // Production Task Card
        this.productionTaskHeading = page.getByRole('heading', { name: 'Production Task' }).or(page.getByText('Production Task', { exact: true })).first();
        this.savedTasksCombobox = page.getByRole('combobox').filter({ hasText: /production task/i }).first();
        this.resetApplyButton = page.getByRole('button', { name: 'Reset & Apply' }).first();
        this.saveAsTaskButton = page.getByRole('button', { name: 'Save As' }).first();
        this.saveTaskButton = page.locator('div:has-text("Production Task") button:has-text("Save")').first();

        // Save As Production Task Modal
        this.saveAsTaskDialog = page.getByRole('dialog').filter({ hasText: 'Save As Production Task' });
        this.taskNameInput = page.locator('#production-task-name');
        this.saveAsTaskOkButton = this.saveAsTaskDialog.getByRole('button', { name: 'OK' }).first();
        this.saveAsTaskCancelButton = this.saveAsTaskDialog.getByRole('button', { name: 'Cancel' }).first();

        // Create Word List Card
        this.createWordListHeading = page.getByRole('heading', { name: 'Create Word List' }).or(page.getByText('Create Word List', { exact: true })).first();
        this.wordListTranscriptSelect = page.locator('div:has-text("Create Word List") button[role="combobox"]').first();
        this.wordListPreviewButton = page.locator('div:has-text("Select Transcript")').locator('..').getByRole('button', { name: 'Preview' }).first().or(page.locator('button:has-text("Preview")').first());
        this.wordListCreateButton = page.getByRole('button', { name: 'Create', exact: true }).first();

        // Additional Files Card
        this.additionalFilesHeading = page.getByRole('heading', { name: 'Additional Files' }).or(page.getByText('Additional Files', { exact: true })).first();
        this.addTranscriptsButton = page.getByRole('button', { name: /Add Transcripts/i }).first();
        this.removeTranscriptFilesButton = page.locator('div:has-text("Transcript files") button:has-text("Remove")').first();
        this.removeAllTranscriptFilesButton = page.locator('div:has-text("Transcript files") button:has-text("Remove All")').first();
        this.addOtherFilesButton = page.getByRole('button', { name: /Add Other Files/i }).first();
        this.removeOtherFilesButton = page.locator('div:has-text("Non-transcript") button:has-text("Remove")').first();
        this.removeAllOtherFilesButton = page.locator('div:has-text("Non-transcript") button:has-text("Remove All")').first();

        // Output Type Card (7 Options)
        this.outputTypeHeading = page.getByRole('heading', { name: 'Output Type' }).or(page.getByText('Output Type', { exact: true })).first();
        this.fullSizeOption = page.getByRole('button', { name: /Full-size/i }).first();
        this.condensedOption = page.getByRole('button', { name: /Condensed/i }).first();
        this.exhibitsFolderOption = page.getByRole('button', { name: /Exhibits Folder/i }).first();
        this.coverPageOnlyOption = page.getByRole('button', { name: 'Cover Page Only', exact: true }).first();
        this.transcriptPagesOnlyOption = page.getByRole('button', { name: 'Transcript Pages Only', exact: true }).first();
        this.indexPagesOnlyOption = page.getByRole('button', { name: 'Index Pages Only', exact: true }).first();
        this.errataPageOnlyOption = page.getByRole('button', { name: 'Errata Page Only', exact: true }).first();

        // PDF Content Card
        this.pdfContentHeading = page.getByRole('heading', { name: 'PDF Content' }).or(page.getByText('PDF Content', { exact: true })).first();
        this.contentCoverPageCheckbox = page.locator('div:has-text("PDF Content") label').filter({ hasText: /^Cover Page$/i }).first().or(page.locator('label').filter({ hasText: /^Cover Page$/i })).first();
        this.contentWordIndexCheckbox = page.locator('label').filter({ hasText: /^Word Index$/i }).first();
        this.contentExhibitsCheckbox = page.locator('div:has-text("PDF Content") label').filter({ hasText: /^Exhibits$/i }).first();
        this.contentAttachmentsCheckbox = page.locator('label').filter({ hasText: /^Attachments$/i }).first();

        // PDF Settings Card
        this.pdfSettingsHeading = page.getByRole('heading', { name: 'PDF Settings' }).or(page.getByText('PDF Settings', { exact: true })).first();
        this.templateCombobox = page.getByRole('combobox').filter({ hasText: /YesLaw_Bitstream|Times_Roman|Acme2|Texas|YesLaw - Lucida/i }).first()
            .or(page.locator('div:has-text("Template") button[role="combobox"]').last());
        
        // Bold Q/A's Radio Options
        this.boldQuestionsRadio = page.locator('label').filter({ hasText: /^Questions$/i }).first();
        this.boldAnswersRadio = page.locator('label').filter({ hasText: /^Answers$/i }).first();
        this.boldFullRadio = page.locator('div:has-text("Bold Q/A\'s") label:has-text("Full")').first();
        this.boldCondensedRadio = page.locator('div:has-text("Bold Q/A\'s") label:has-text("Condensed")').first();

        // Timestamps Checkboxes
        this.timestampFullCheckbox = page.locator('div:has-text("Timestamps:") label:has-text("Full")').first();
        this.timestampCondensedCheckbox = page.locator('div:has-text("Timestamps:") label:has-text("Condensed")').first();

        // Borders Checkboxes
        this.includeFullTranscriptBorderCheckbox = page.locator('label:has-text("Include full-sized transcript border")').first();
        this.masterIndexCheckbox = page.locator('label:has-text("Master Index")').first();

        // Page Borders Checkboxes
        this.fullSizeCoverPageBorderCheckbox = page.locator('label:has-text("Full size cover page")').first();
        this.fullSizeCaptionPageBorderCheckbox = page.locator('label:has-text("Full size caption page")').first();
        this.condensedCoverPageBorderCheckbox = page.locator('label:has-text("Condensed cover page")').first();
        this.condensedCaptionPageBorderCheckbox = page.locator('label:has-text("Condensed caption page")').first();

        // Caption Page Options
        this.includeHeaderOnCaptionCheckbox = page.locator('label:has-text("Include header on caption page")').first();
        this.includeFooterOnCaptionCheckbox = page.locator('label:has-text("Include footer on caption page")').first();
        this.generateProductionReportCheckbox = page.locator('label:has-text("Generate Production Report")').first();
        this.emailReportCheckbox = page.locator('label:has-text("Email Report")').first();
        this.augmentCheckbox = page.locator('label:has-text("Augment")').first();

        // Watermark Controls
        this.watermarkInput = page.getByRole('textbox', { name: /Watermark text/i }).or(page.getByPlaceholder('Watermark text')).first();
        this.watermarkSizeInput = page.getByRole('spinbutton').or(page.locator('input[type="number"]')).first();
        this.watermarkPresets = {
            attorneysEyesOnly: page.getByRole('button', { name: 'Attorneys Eyes Only', exact: true }),
            confidential: page.getByRole('button', { name: 'Confidential', exact: true }),
            highlyConfidential: page.getByRole('button', { name: 'Highly Confidential', exact: true }),
            readAndSignOnly: page.getByRole('button', { name: 'Read and Sign Only', exact: true }),
            rough: page.getByRole('button', { name: 'ROUGH', exact: true }),
            sealed: page.getByRole('button', { name: 'SEALED', exact: true })
        };

        // Sticky Bottom Action Bar
        this.bottomPreviewButton = page.locator('div:has-text("Produce Files")').getByRole('button', { name: 'Preview', exact: true }).or(page.getByRole('button', { name: 'Preview', exact: true })).last();
        this.produceFilesButton = page.getByRole('button', { name: 'Produce Files', exact: true }).first();

        // ==========================================
        // 7. RIGHT-HAND PREVIEW PANEL
        // ==========================================
        this.transcriptPreviewTab = page.getByRole('tab', { name: 'Transcript Preview' }).or(page.getByText('Transcript Preview', { exact: true })).first();
        this.wordListPreviewTab = page.getByRole('tab', { name: 'Word List Preview' }).or(page.getByText('Word List Preview', { exact: true })).first();
        this.searchTranscriptInput = page.getByPlaceholder(/Search transcript/i).first();
        this.indexStartView = page.locator('div:has-text("Index Start") button:has-text("View")').first();
        this.indexStartSet = page.locator('div:has-text("Index Start") button:has-text("Set")').first();
        this.indexEndView = page.locator('div:has-text("Index End") button:has-text("View")').first();
        this.indexEndSet = page.locator('div:has-text("Index End") button:has-text("Set")').first();
        this.transcriptPreviewLines = page.locator('div.monaco-editor, pre, div:has(> span.tabular-nums)');
        this.wordListPreviewDoc = page.locator('div:has-text("Word List Preview")');
        this.downloadWordListButton = page.locator('button[title*="Download"], div:has-text("Word List Preview") button:has(svg.lucide-download)').first();
    }

    // ==========================================
    // ACTION HELPER METHODS
    // ==========================================

    /**
     * Switch between top-level tabs
     * @param {'Transcript'|'Signatures & Stamps'|'Exhibits'|'Bookmarks'|'Output'} tabName
     */
    async switchTab(tabName) {
        const tab = this.page.getByRole('tab', { name: new RegExp('^' + tabName, 'i') })
            .or(this.page.locator('[role="tab"], button').filter({ hasText: new RegExp('^' + tabName, 'i') }))
            .first();
        await tab.waitFor({ state: 'visible', timeout: 30000 });
        await tab.click();
        await this.page.waitForTimeout(600);
    }

    /**
     * Switch Bookmarks sub-tab
     * @param {'Transcripts'|'Sessions'|'Examinations'|'Exhibits'} subTab
     */
    async switchBookmarksSubTab(subTab) {
        const btn = this.page.getByRole('tab', { name: new RegExp('^' + subTab, 'i') })
            .or(this.page.locator('[role="tab"]').filter({ hasText: new RegExp('^' + subTab, 'i') }))
            .first();
        await btn.waitFor({ state: 'visible', timeout: 15000 });
        await btn.click();
        await this.page.waitForTimeout(400);
    }

    /**
     * Select output type pill
     * @param {'Full-size'|'Condensed'|'Exhibits Folder'|'Cover Page Only'|'Transcript Pages Only'|'Index Pages Only'|'Errata Page Only'} typeName
     */
    async selectOutputType(typeName) {
        const option = this.page.getByRole('button', { name: new RegExp(typeName, 'i') }).first();
        await option.scrollIntoViewIfNeeded();
        await option.click();
    }

    /**
     * Select PDF template from dropdown
     * @param {string} templateName e.g. "YesLaw_Bitstream", "Texas", "YesLaw - Helvetica"
     */
    async selectTemplate(templateName) {
        await this.templateCombobox.scrollIntoViewIfNeeded();
        await this.templateCombobox.click();
        await this.page.getByRole('option', { name: templateName }).or(this.page.locator(`[role="option"]:has-text("${templateName}")`)).click();
    }

    /**
     * Set watermark custom text and size
     * @param {string} text
     * @param {number|string} [size=60]
     */
    async setWatermark(text, size = 60) {
        await this.watermarkInput.scrollIntoViewIfNeeded();
        await this.watermarkInput.fill(text);
        if (size && await this.watermarkSizeInput.isVisible().catch(() => false)) {
            await this.watermarkSizeInput.fill(String(size));
        }
    }

    /**
     * Click a quick preset watermark
     * @param {'Attorneys Eyes Only'|'Confidential'|'Highly Confidential'|'Read and Sign Only'|'ROUGH'|'SEALED'} presetName
     */
    async selectWatermarkPreset(presetName) {
        const preset = this.page.getByRole('button', { name: presetName, exact: true });
        await preset.scrollIntoViewIfNeeded();
        await preset.click();
    }

    /**
     * Trigger Live Preview compilation
     */
    async clickPreview() {
        await this.bottomPreviewButton.scrollIntoViewIfNeeded();
        await this.bottomPreviewButton.click();
    }

    /**
     * Produce final deliverable files
     */
    async clickProduceFiles() {
        await this.produceFilesButton.scrollIntoViewIfNeeded();
        await this.produceFilesButton.click();
    }
}

module.exports = PublishPage;
