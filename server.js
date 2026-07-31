const express = require('express');
const multer = require('multer');
const { spawn, exec } = require('child_process');
const path = require('path');
const fs = require('fs');
const plist = require('plist');

const app = express();
const PORT = process.env.PORT || 3000;

// Multer storage configuration
const upload = multer({ dest: 'uploads/' });

app.use(express.static('public'));
app.use('/downloads', express.static('downloads'));

// Ensure required working folders exist
if (!fs.existsSync('uploads')) fs.mkdirSync('uploads');
if (!fs.existsSync('downloads')) fs.mkdirSync('downloads');

app.post('/api/sign', upload.fields([
  { name: 'ipa', maxCount: 1 },
  { name: 'p12', maxCount: 1 },
  { name: 'mobileprovision', maxCount: 1 }
]), (req, res) => {
  // Set headers for Server-Sent Events (Live Terminal Stream)
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');

  const log = (msg) => {
    res.write(`data: ${JSON.stringify({ type: 'log', message: msg })}\n\n`);
  };

  const sendResult = (data) => {
    res.write(`data: ${JSON.stringify({ type: 'result', data })}\n\n`);
    res.end();
  };

  try {
    const files = req.files;
    const { p12_password, custom_bundle_id, custom_app_name } = req.body;

    if (!files.ipa || !files.p12 || !files.mobileprovision) {
      log('❌ Error: Missing required files (.ipa, .p12, or .mobileprovision).');
      return sendResult({ success: false, error: 'Missing required files.' });
    }

    log('🚀 Starting Tlsigndev Signing Pipeline...');

    const ipaPath = files.ipa[0].path;
    const p12Path = files.p12[0].path;
    const profilePath = files.mobileprovision[0].path;
    const ipaSizeMB = files.ipa[0].size / (1024 * 1024);

    const timestamp = Date.now();
    const sessionDirName = `session_${timestamp}`;
    const sessionDirPath = path.join(__dirname, 'downloads', sessionDirName);
    fs.mkdirSync(sessionDirPath);

    const outputIpaName = `app.ipa`;
    const outputPath = path.join(sessionDirPath, outputIpaName);

    // Build zsign arguments
    const zsignArgs = [
      '-k', p12Path,
      '-m', profilePath,
      '-o', outputPath
    ];

    if (p12_password) zsignArgs.push('-p', p12_password);
    if (custom_bundle_id) zsignArgs.push('-b', custom_bundle_id);
    if (custom_app_name) zsignArgs.push('-n', custom_app_name);
    zsignArgs.push(ipaPath);

    log(`[zsign] Executing: zsign -k [cert] -m [profile] -o app.ipa...`);

    // Spawn zsign process to stream logs in real-time
    const child = spawn('zsign', zsignArgs);

    child.stdout.on('data', (data) => {
      const lines = data.toString().split('\n').filter(Boolean);
      lines.forEach(line => log(`[zsign] ${line}`));
    });

    child.stderr.on('data', (data) => {
      const lines = data.toString().split('\n').filter(Boolean);
      lines.forEach(line => log(`[zsign-err] ${line}`));
    });

    child.on('close', (code) => {
      // Clean up uploaded temporary files immediately
      if (fs.existsSync(ipaPath)) fs.unlinkSync(ipaPath);
      if (fs.existsSync(p12Path)) fs.unlinkSync(p12Path);
      if (fs.existsSync(profilePath)) fs.unlinkSync(profilePath);

      if (code !== 0) {
        log(`❌ zsign exited with error code ${code}`);
        fs.rmSync(sessionDirPath, { recursive: true, force: true });
        return sendResult({ success: false, error: `zsign failed with exit code ${code}` });
      }

      log('✅ Application successfully re-signed!');
      log('📦 Extracting Info.plist for OTA Manifest creation...');

      // Extract Info.plist out of the signed IPA
      const extractCmd = `unzip -p "${outputPath}" "Payload/*.app/Info.plist" > "${path.join(sessionDirPath, 'Info.plist')}"`;

      exec(extractCmd, (plistErr) => {
        let bundleId = custom_bundle_id || 'com.tlsigndev.app';
        let appName = custom_app_name || 'Signed App';
        let version = '1.0.0';

        const plistPath = path.join(sessionDirPath, 'Info.plist');
        if (!plistErr && fs.existsSync(plistPath)) {
          try {
            const parsedPlist = plist.parse(fs.readFileSync(plistPath, 'utf8'));
            bundleId = custom_bundle_id || parsedPlist.CFBundleIdentifier || bundleId;
            appName = custom_app_name || parsedPlist.CFBundleDisplayName || parsedPlist.CFBundleName || appName;
            version = parsedPlist.CFBundleShortVersionString || version;
            fs.unlinkSync(plistPath);
            log(`[plist] Parsed Metadata -> Name: "${appName}", Bundle ID: "${bundleId}", Version: "${version}"`);
          } catch (e) {
            log('[plist] Warning: Failed to parse Info.plist, using fallback metadata.');
          }
        }

        // Generate OTA Manifest plist
        const protocol = req.protocol;
        const host = req.get('host');
        const ipaDownloadUrl = `${protocol}://${host}/downloads/${sessionDirName}/${outputIpaName}`;

        const manifestContent = `<?xml version="1.0" encoding="UTF-8"?>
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
                    <string>${ipaDownloadUrl}</string>
                </dict>
            </array>
            <key>metadata</key>
            <dict>
                <key>bundle-identifier</key>
                <string>${bundleId}</string>
                <key>bundle-version</key>
                <string>${version}</string>
                <key>kind</key>
                <string>software</string>
                <key>title</key>
                <string>${appName}</string>
            </dict>
        </dict>
    </array>
</dict>
</plist>`;

        const manifestFilename = `${appName.replace(/[^a-zA-Z0-9]/g, '_')}.plist`;
        fs.writeFileSync(path.join(sessionDirPath, manifestFilename), manifestContent);
        log('📄 Generated manifest.plist for OTA deployment.');

        const manifestUrl = `${protocol}://${host}/downloads/${sessionDirName}/${manifestFilename}`;
        const otaInstallUrl = `itms-services://?action=download-manifest&url=${encodeURIComponent(manifestUrl)}`;

        // Dynamic expiration timer setup (10 mins base + 2 mins per 50MB)
        const cleanupDelayMs = Math.max(10, Math.ceil(10 + (ipaSizeMB / 50) * 2)) * 60 * 1000;
        log(`⏳ Session scheduled for automatic cleanup in ${Math.round(cleanupDelayMs / 60000)} minutes.`);

        setTimeout(() => {
          if (fs.existsSync(sessionDirPath)) {
            fs.rmSync(sessionDirPath, { recursive: true, force: true });
            console.log(`[Tlsigndev] Cleaned up session directory: ${sessionDirName}`);
          }
        }, cleanupDelayMs);

        log('🎉 Process complete!');

        return sendResult({
          success: true,
          appName,
          bundleId,
          version,
          otaUrl: otaInstallUrl,
          directIpaUrl: `/downloads/${sessionDirName}/${outputIpaName}`,
          expiresInMinutes: Math.round(cleanupDelayMs / 60000)
        });
      });
    });

  } catch (err) {
    log(`❌ Critical Server Error: ${err.message}`);
    sendResult({ success: false, error: err.message });
  }
});

app.listen(PORT, () => {
  console.log(`Tlsigndev server running on port ${PORT}`);
});
