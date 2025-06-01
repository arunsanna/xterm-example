console.log("Main.js loaded");

console.log("Main.js loaded");

const terminalContainer = document.getElementById('terminal');
const term = new Terminal({
    cursorBlink: true,
    rows: 24, // Default rows
});

const fitAddon = new FitAddon.FitAddon();
const webLinksAddon = new WebLinksAddon.WebLinksAddon();
const attachAddon = new AttachAddon.AttachAddon(createWebSocket()); // WebSocket will be created here

term.loadAddon(fitAddon);
term.loadAddon(webLinksAddon);
term.loadAddon(attachAddon); // Load AttachAddon

term.open(terminalContainer);
fitAddon.fit();
term.focus();

term.writeln('\x1b[1;36mConnecting to terminal server...\x1b[0m'); // Cyan color for connecting message

window.addEventListener('resize', () => {
    fitAddon.fit();
    // Optionally, you could inform the backend about pty resize if needed
    // For example, by sending a special message over WebSocket
});

function createWebSocket() {
    const protocol = (location.protocol === 'https:') ? 'wss://' : 'ws://';
    const host = location.host; // Uses the same host as the HTTP server
    const socketURL = `${protocol}${host}/terminals`;
    const socket = new WebSocket(socketURL);

    socket.onopen = () => {
        console.log('WebSocket connection established.');
        term.writeln('\r\n\x1b[1;32mConnection established. Terminal is ready.\x1b[0m'); // Green color
        term.writeln('Type `exit` to close this terminal session.');
    };

    socket.onclose = (event) => {
        console.log('WebSocket connection closed.', event);
        let message = `\r\n\x1b[1;31mDisconnected from server (Code: ${event.code}`;
        if (event.reason) {
            message += `, Reason: ${event.reason}`;
        }
        message += ').\x1b[0m';
        term.writeln(message);
        term.writeln('\x1b[1;33mPlease refresh the page to reconnect.\x1b[0m'); // Yellow color
        // Optionally, disable the terminal: term.dispose() or term.setOption('disableStdin', true);
    };

    socket.onerror = (error) => {
        console.error('WebSocket error:', error);
        term.writeln(`\r\n\x1b[1;31mWebSocket Error: Could not connect to the terminal server.\x1b[0m`);
        term.writeln('\x1b[1;33mPlease ensure the server is running and refresh the page.\x1b[0m');
        // It's good practice to close the socket if a critical error occurs,
        // though onerror is often followed by onclose.
        if (socket.readyState === WebSocket.OPEN) {
            socket.close();
        }
    };
    return socket;
}

// Example: Alert after 2 seconds (commented out as it's not relevant for the terminal)
// setTimeout(() => {
//     alert("Thanks for visiting!");
// }, 2000);
