
// @ts-check
const { defineConfig, devices } = require('@playwright/test');
require('dotenv').config({ override: true });

const isEvidenceMode = process.env.CAPTURE_PROOF === 'true' || process.env.EVIDENCE === 'true';

module.exports = defineConfig({

    testDir: './tests',

    timeout: 45 * 1000,

    expect: {
        timeout: 12 * 1000,
    },

    fullyParallel: false,

    reporter: [
        ['list'],
        ['html', { outputFolder: 'playwright-report', open: 'never' }]
    ],

    use: {
        baseURL: 'https://dev.steno.one/',
        trace: isEvidenceMode ? 'on' : 'on-first-retry',
        screenshot: isEvidenceMode ? 'on' : 'only-on-failure',
        video: isEvidenceMode ? 'on' : 'retain-on-failure',
        headless: false,
        launchOptions: {
            slowMo: 1000
        },
    },

    projects: [

        // Step 1: Login once and save authentication state
        {
            name: 'setup',
            testMatch: /auth\.setup\.js/,
        },

        // Step 2: Reuse saved authentication state
        {
            name: 'chromium',
            use: {
                ...devices['Desktop Chrome'],
                storageState: '.auth/user.json',
            },
            dependencies: ['setup'],
        },

    ],

});
