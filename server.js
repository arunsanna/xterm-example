const express = require('express');
const path = require('path');
const expressWs = require('express-ws');
const Docker = require('dockerode');

const app = express();
const docker = new Docker();
expressWs(app); // Initialize express-ws

const port = process.env.PORT || 3000;

// Serve static files from the 'public' directory
app.use(express.static(path.join(__dirname, 'public')));

// Serve index.html for the root route
app.get('/', (req, res) => {
    res.sendFile(path.join(__dirname, 'index.html'));
});

// WebSocket route for terminal interaction
app.ws('/terminals', (ws, req) => {
    console.log('[WebSocket] Client connected.');
    let containerInstance; // To store the container object

    const containerOptions = {
        Image: 'alpine:latest', // Using a small image with a shell
        Cmd: ['/bin/sh', '-i'], // Interactive shell
        AttachStdin: true,
        AttachStdout: true,
        AttachStderr: true,
        Tty: true,
        OpenStdin: true,
        StdinOnce: false,
        // Env: ['TERM=xterm'], // Ensuring TERM variable is set for xterm.js compatibility
        HostConfig: {
            AutoRemove: true // Automatically remove the container when it exits
        }
    };

    docker.createContainer(containerOptions)
        .then(container => {
            containerInstance = container;
            return container.start();
        })
        .then(() => {
            return containerInstance.attach({
                stream: true,
                stdin: true,
                stdout: true,
                stderr: true
            });
        })
        .then(stream => {
            console.log('[Docker] Container started and stream attached for client:', req.socket.remoteAddress);

            // Forward data from container to WebSocket
            stream.on('data', (chunk) => {
                if (ws.readyState === WebSocket.OPEN) {
                    ws.send(chunk);
                }
            });

            // Forward data from WebSocket to container
            ws.on('message', (data) => {
                if (stream.writable) {
                    stream.write(data);
                } else {
                    console.log('[Docker Stream] Attempted to write to a non-writable stream.');
                }
            });

            // Handle container exit / stream end
            stream.on('end', () => {
                console.log('[Docker Stream] Stream ended (container likely exited) for client:', req.socket.remoteAddress);
                if (ws.readyState === WebSocket.OPEN) {
                    ws.close(1000, "Container exited");
                }
            });
            stream.on('error', (streamErr) => { // Renamed to avoid conflict
                console.error('[Docker Stream Error] Error on stream for client:', req.socket.remoteAddress, streamErr);
                if (ws.readyState === WebSocket.OPEN) {
                     ws.send(`\r\n[Server Error] Container stream error: ${streamErr.message}\r\n`);
                     ws.close(1011, "Container stream error");
                }
            });

            // Initial friendly message and prompt setup
            // This needs to be written to the stream AFTER it's confirmed to be flowing
            // For TTY enabled containers, just starting the shell is often enough.
            // The Cmd: ['/bin/sh', '-i'] should provide an interactive prompt.
            // stream.write("echo 'Connected to Alpine container. Type commands below.'\n");
            // stream.write("PS1='$ ' sh\n"); // Start a shell with a simple prompt
            // Forcing a PS1 might be problematic if the image doesn't have sh or if it's a different shell.
            // The default shell prompt from `Cmd: ['/bin/sh', '-i']` should appear.

        })
        .catch(error => { // Renamed to avoid conflict
            console.error('[Docker Error] Failed to create/start/attach container for client:', req.socket.remoteAddress, error);
            if (ws.readyState === WebSocket.OPEN) {
                ws.send(`\r\n[Server Error] Could not start terminal session: ${error.message}\r\n`);
                ws.close(1011, "Container initialization failed"); // Internal error
            }
            // Attempt to clean up if container was partially created and instance exists
            if (containerInstance) {
                console.log('[Docker Cleanup] Attempting to remove partially created container:', containerInstance.id);
                containerInstance.remove({ force: true })
                    .catch(removeErr => console.error('[Docker Cleanup Error] Error removing failed container:', containerInstance.id, removeErr));
            }
        });

    ws.on('close', (code, reason) => {
        console.log(`[WebSocket] Client disconnected. Code: ${code}, Reason: ${reason || 'N/A'}, Client: ${req.socket.remoteAddress}`);
        if (containerInstance) {
            console.log('[Docker Cleanup] Stopping and removing container due to WebSocket close:', containerInstance.id);
            containerInstance.stop()
                .catch(stopErr => {
                    console.error('[Docker Cleanup Error] Error stopping container:', containerInstance.id, stopErr);
                    // If stopping fails, still try to remove, especially if it's already stopped (e.g., error code 304)
                })
                .then(() => containerInstance.remove())
                .catch(removeErr => console.error('[Docker Cleanup Error] Error removing container:', containerInstance.id, removeErr))
                .finally(() => console.log('[Docker Cleanup] Container cleanup process finished for:', containerInstance.id));
        }
    });

    ws.on('error', (wsError) => { // Renamed to avoid conflict
        console.error('[WebSocket Error] Error on WebSocket connection for client:', req.socket.remoteAddress, wsError);
        // The 'close' event will usually follow, which handles container cleanup.
    });
});

app.listen(port, () => {
    console.log(`Server is running on http://localhost:${port}`);
});
