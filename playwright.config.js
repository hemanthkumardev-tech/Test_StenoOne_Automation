// @ts-check
const { defineConfig, devices } = require('@playwright/test');
const fs = require('fs');
require('dotenv').config({ override: true });

const isCI = !!process.env.CI;
const isEvidenceMode = process.env.CAPTURE_PROOF === 'true' || process.env.EVIDENCE === 'true';

module.exports = defineConfig({

    testDir: './tests',

    // Extended timeout for dynamic job creation & file processing
    timeout: 90 * 1000,

    expect: {
        timeout: 15 * 1000,
    },

    fullyParallel: false,
    workers: 1,

    // Automatic retries in CI environments to guard against transient network delays
    retries: isCI ? 2 : 0,

    reporter: isCI
        ? [
            ['list'],
            ['html', { outputFolder: 'playwright-report', open: 'never' }],
            ['github']
        ]
        : [
            ['list'],
            ['html', { outputFolder: 'playwright-report', open: 'never' }]
        ],

    use: {
        baseURL: process.env.BASE_URL || 'https://dev.steno.one/',
        trace: isEvidenceMode ? 'on' : 'on-first-retry',
        screenshot: isEvidenceMode ? 'on' : 'only-on-failure',
        video: isEvidenceMode ? 'on' : 'retain-on-failure',
        headless: isCI ? true : false,
        launchOptions: {
            // No arbitrary slowMo delay in CI pipelines, gentle slowMo locally for observation
            slowMo: isCI ? 0 : 300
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
                storageState: fs.existsSync('.auth/user.json') ? '.auth/user.json' : undefined,
            },
            dependencies: ['setup'],
        },

    ],

});
