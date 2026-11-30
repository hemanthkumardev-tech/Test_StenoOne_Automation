const fs = require('fs');
const path = require('path');

let stepCounter = {};

/**
 * Capture proof screenshot, save to evidence directory, and attach to Playwright HTML report.
 * 
 * @param {import('@playwright/test').Page} page - Playwright Page instance
 * @param {import('@playwright/test').TestInfo} testInfo - Playwright TestInfo fixture
 * @param {Object} options - Configuration options
 * @param {string} options.stepName - Concise, descriptive step identifier (e.g. "Job_Details_Sync_Card")
 * @param {string} [options.description] - Human-readable explanation of what is verified
 * @param {boolean} [options.fullPage=false] - Whether to capture full scrollable page
 * @returns {Promise<string|null>} Path to saved screenshot or null if failed
 */
async function captureStepProof(page, testInfo, options = {}) {
    const { stepName = 'step', description = '', fullPage = false } = options;
    if (!page) return null;

    try {
        // Derive suite folder name from the test spec file
        const fileBasename = testInfo?.file ? path.basename(testInfo.file, '.spec.js') : 'test';
        const moduleCategory = options.module || (fileBasename.startsWith('publish') ? 'publish' : 'sync_generator');
        const suiteFolder = path.join(process.cwd(), 'evidence', moduleCategory, fileBasename);
        fs.mkdirSync(suiteFolder, { recursive: true });

        // Maintain 2-digit sequential step counter per suite
        if (!stepCounter[fileBasename]) {
            stepCounter[fileBasename] = 1;
        }
        const indexStr = String(stepCounter[fileBasename]++).padStart(2, '0');
        const sanitizedStep = stepName.replace(/[^a-zA-Z0-9_-]/g, '_').toLowerCase();
        const filename = `${indexStr}_${sanitizedStep}.png`;
        const targetPath = path.join(suiteFolder, filename);

        // Capture screenshot
        await page.screenshot({ path: targetPath, fullPage });

        // Attach to Playwright HTML report
        if (testInfo && typeof testInfo.attach === 'function') {
            await testInfo.attach(`PROOF: ${stepName}`, {
                path: targetPath,
                contentType: 'image/png'
            });
        }

        const currentUrl = page.url ? page.url() : 'N/A';
        console.log(`[PROOF CAPTURED] Step ${indexStr}: "${stepName}" -> evidence/${moduleCategory}/${fileBasename}/${filename}`);

        // Maintain execution proof markdown report inside the evidence folder
        const summaryPath = path.join(suiteFolder, 'EXECUTION_PROOF.md');
        const timestamp = new Date().toLocaleTimeString();
        const row = `| ${indexStr} | **${stepName}** | ${description || '-'} | \`${currentUrl}\` | [View Screenshot](./${filename}) | ${timestamp} |\n`;

        if (!fs.existsSync(summaryPath)) {
            const header = `# Test Execution Proof Summary: ${fileBasename}\n\n` +
                `> **Suite:** \`${fileBasename}.spec.js\`  \n` +
                `> **Generated at:** ${new Date().toISOString()}  \n\n` +
                `| # | Step Name | Verification Details | Page URL | Screenshot Link | Time |\n` +
                `|:---:|:---|:---|:---|:---:|:---:|\n`;
            fs.writeFileSync(summaryPath, header + row);
        } else {
            fs.appendFileSync(summaryPath, row);
        }

        return targetPath;
    } catch (err) {
        console.warn(`[PROOF WARNING] Could not capture screenshot for "${stepName}": ${err.message}`);
        return null;
    }
}

/**
 * Reset sequential step counters
 */
function resetProofCounters() {
    stepCounter = {};
}

module.exports = {
    captureStepProof,
    resetProofCounters
};
