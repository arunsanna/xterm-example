const puppeteer = require('puppeteer');
const assert = require('assert');

(async () => {
    let browser;
    let serverProcess; // To hold the server process if we start it from the test

    try {
        console.log('Starting server for E2E test...');
        // We need to ensure the server is running.
        // For simplicity in this subtask, we'll assume the server is started separately.
        // In a real CI setup, you'd start it here:
        // const { spawn } = require('child_process');
        // serverProcess = spawn('node', ['server.js']);
        // await new Promise(resolve => setTimeout(resolve, 3000)); // Wait for server to start

        console.log('Launching browser...');
        browser = await puppeteer.launch({
            headless: true, // Run headless
            args: ['--no-sandbox', '--disable-setuid-sandbox'] // Necessary for some environments
        });
        const page = await browser.newPage();

        page.on('console', msg => console.log('PAGE LOG:', msg.text()));

        console.log('Navigating to application...');
        await page.goto('http://localhost:3000', { waitUntil: 'networkidle0' });

        console.log('Waiting for terminal to initialize and connect...');
        // Wait for the "Connected" message or a prompt
        await page.waitForFunction(
            () => document.body.innerText.includes('Connection established. Terminal is ready.') || document.body.innerText.includes('#') || document.body.innerText.includes('$'),
            { timeout: 20000 } // Increased timeout for slower CI environments
        );
        console.log('Terminal connected message found.');

        // Give a slight delay for xterm to be fully ready for input
        await new Promise(resolve => setTimeout(resolve, 1000)); // Increased delay

        console.log('Typing "echo hello world" into terminal...');
        await page.keyboard.type('echo hello world\r'); // \r for Enter

        console.log('Waiting for output "hello world"...');
        await page.waitForFunction(
            () => document.body.innerText.includes('hello world'),
            { timeout: 15000 } // Increased timeout
        );
        console.log('Output "hello world" found.');

        // Test exit command
        console.log('Typing "exit" into terminal...');
        await page.keyboard.type('exit\r');

        console.log('Waiting for "Disconnected" message...');
         await page.waitForFunction(
            () => document.body.innerText.includes('Disconnected from server'),
            { timeout: 10000 }
        );
        console.log('Exit successful, disconnected message found.');

        console.log('E2E test passed!');

    } catch (error) {
        console.error('E2E test failed:', error);
        process.exitCode = 1; // Indicate failure
    } finally {
        if (browser) {
            console.log('Closing browser...');
            await browser.close();
        }
        // if (serverProcess) {
        //     console.log('Stopping server...');
        //     serverProcess.kill();
        // }
        // Note: The server needs to be running for this test.
        // The user will be instructed to run `node server.js` separately.
        console.log(`Test finished. Exit code: ${process.exitCode || 0}`);
    }
})();
