const express = require('express');
const multer = require('multer');
const cors = require('cors');
const fs = require('fs');
const path = require('path');
const { exec } = require('child_process');

const app = express();

// 1. Enable CORS & JSON parsing with high payload limits
app.use(cors());
app.use(express.json({ limit: '1000mb' }));
app.use(express.urlencoded({ limit: '1000mb', extended: true }));

// Serve public files (frontend UI)
app.use(express.static(path.join(__dirname, 'public')));

// Create uploads directory
const uploadDir = path.join(__dirname, 'uploads');
if (!fs.existsSync(uploadDir)) {
    fs.mkdirSync(uploadDir, { recursive: true });
}

// 2. Direct-to-Disk Multer Storage (Prevents RAM lockup on large files)
const storage = multer.diskStorage({
    destination: (req, file, cb) => cb(null, uploadDir),
    filename: (req, file, cb) => {
        const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1E9);
        cb(null, uniqueSuffix + '-' + file.originalname.replace(/\s+/g, '_'));
    }
});

const upload = multer({
    storage: storage,
    limits: {
        fileSize: 1000 * 1024 * 1024, // 1 GB limit
        fieldSize: 1000 * 1024 * 1024
    }
});

// Serve signed IPAs for download
app.use('/download', express.static(uploadDir));

// Helper: Extract real metadata from uploaded IPA using unzip + plistutil
function extractIpaMetadata(ipaPath) {
    return new Promise((resolve) => {
        const extractCmd = `unzip -p "${ipaPath}" "Payload/*.app/Info.plist" | plistutil -i -`;

        exec(extractCmd, (error, stdout) => {
            if (error || !stdout) {
                console.error('Info.plist extraction failed:', error?.message);
                return resolve({
                    bundleId: 'com.unknown.app',
                    bundleVersion: '1.0.0',
                    appName: 'Signed App'
                });
            }

            const getPlistValue = (key) => {
                const regex = new RegExp(`<key>${key}</key>\\s*<string>(.*?)</string>`, 'i');
                const match = stdout.match(regex);
                return match ? match[1] : null;
            };

            const bundleId = getPlistValue('CFBundleIdentifier') || 'com.unknown.app';
            const bundleVersion = getPlistValue('CFBundleShortVersionString') || getPlistValue('CFBundleVersion') || '1.0.0';
            const appName = getPlistValue('CFBundleDisplayName') || getPlistValue('CFBundleName') || 'Signed App';

            resolve({ bundleId, bundleVersion, appName });
        });
    });
}

// Main Signing Endpoint
app.post('/sign', upload.fields([
    { name: 'ipa', maxCount: 1 },
    { name: 'p12', maxCount: 1 },
    { name: 'mobileprovision', maxCount: 1 }
]), async (req, res) => {
    console.log('Upload received. Extracting metadata...');
    
    try {
        const ipaFile = req.files['ipa'] ? req.files['ipa'][0] : null;
        const p12File = req.files['p12'] ? req.files['p12'][0] : null;
        const provFile = req.files['mobileprovision'] ? req.files['mobileprovision'][0] : null;
        const password = req.body.password || '';

        if (!ipaFile || !p12File || !provFile) {
            return res.status(400).json({ error: 'Missing required files (IPA, P12, or MobileProvision).' });
        }

        // 1. Extract metadata from upload
        const meta = await extractIpaMetadata(ipaFile.path);

        const buildId = Date.now();
        const signedFilename = `signed-${buildId}.ipa`;
        const outputIpaPath = path.join(uploadDir, signedFilename);

        console.log(`Signing application: ${meta.appName} (${meta.bundleId})`);

        // 2. Run zsign command
        const command = `zsign -k "${p12File.path}" -p "${password}" -m "${provFile.path}" -o "${outputIpaPath}" "${ipaFile.path}"`;

        exec(command, { maxBuffer: 1024 * 1024 * 50 }, (error, stdout, stderr) => {
            // Clean up temporary certificate & source IPA files
            [ipaFile.path, p12File.path, provFile.path].forEach(p => {
                if (fs.existsSync(p)) fs.unlinkSync(p);
            });

            if (error) {
                console.error(`zsign error: ${stderr}`);
                return res.status(500).json({ error: 'Signing process failed', details: stderr });
            }

            // Construct URLs
            const host = req.get('host');
            const protocol = req.protocol === 'https' || req.get('x-forwarded-proto') === 'https' ? 'https' : 'http';
            const baseUrl = `${protocol}://${host}`;

            const ipaDownloadUrl = `${baseUrl}/download/${signedFilename}`;
            const plistUrl = `${baseUrl}/plist/${signedFilename}?bid=${encodeURIComponent(meta.bundleId)}&v=${encodeURIComponent(meta.bundleVersion)}&name=${encodeURIComponent(meta.appName)}`;
            const otaInstallUrl = `itms-services://?action=download-manifest&url=${encodeURIComponent(plistUrl)}`;

            console.log('Signing complete! Returning OTA link.');

            res.json({
                success: true,
                appName: meta.appName,
                bundleId: meta.bundleId,
                version: meta.bundleVersion,
                downloadUrl: ipaDownloadUrl,
                otaInstallUrl: otaInstallUrl
            });
        });
    } catch (err) {
        console.error('Server execution error:', err);
        res.status(500).json({ error: 'Internal Server Error' });
    }
});

// Plist Endpoint for iOS OTA
app.get('/plist/:filename', (req, res) => {
    const filename = req.params.filename;
    const bundleId = req.query.bid || 'com.unknown.app';
    const bundleVersion = req.query.v || '1.0.0';
    const appName = req.query.name || 'Signed App';

    const host = req.get('host');
    const ipaUrl = `https://${host}/download/${filename}`;

    const plistXml = `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
    <key>items</key>
    <array>
        <dict>
            <key>assets</key>
            <array>
                <dict>
                    <key>kind</key>
                    <string>software-package</string>
                    <key>url</key>
                    <string>${ipaUrl}</string>
                </dict>
            </array>
            <key>metadata</key>
            <dict>
                <key>bundle-identifier</key>
                <string>${bundleId}</string>
                <key>bundle-version</key>
                <string>${bundleVersion}</string>
                <key>kind</key>
                <string>software</string>
                <key>title</key>
                <string>${appName}</string>
            </dict>
        </dict>
    </array>
</dict>
</plist>`;

    res.header('Content-Type', 'application/x-plist');
    res.send(plistXml);
});

// Root & Health check routes
app.get('/health', (req, res) => res.send('OK'));

// Start Server and set connection timeouts
const PORT = process.env.PORT || 8080;
const server = app.listen(PORT, '0.0.0.0', () => {
    console.log(`TLSign Server listening on port ${PORT}`);
});

// 3. Extend HTTP Server Keep-Alive & Connection Timeouts for large uploads
server.keepAliveTimeout = 600000; // 10 minutes
server.headersTimeout = 605000;   // slightly higher than keepAliveTimeout
