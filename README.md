# TLSign Documentation

A web-based iOS IPA signing application built with Node.js, Express, and zsign.

---

## Overview

TLSign provides a web browser interface for uploading and digitally signing iOS IPA files. It handles the code-signing process on the backend by executing `zsign` with user-provided Apple Developer credentials, making it suitable for private app deployment and internal development testing.

### Core Features
* **Web UI Dashboard:** Interfaces directly with the backend to handle file selection and display step-by-step progress logging.
* **Automated zsign Build:** The Docker environment automatically compiles and configures `zsign` and its C++/OpenSSL dependencies inside the container. No manual installation required!
* **Storage Optimization:** Automatically deletes temporary input files and generated build artifacts immediately after processing to prevent server disk overflow.
* **Containerized Deployment:** Uses a multi-stage Docker setup ensuring consistent execution across any cloud host or local machine.

---

## Technical Architecture and Request Flow

1. **Upload Request:** The client submits a multipart form request containing the required payload:
   * **IPA file** (`.ipa`)
   * **P12 Certificate** (`.p12`)
   * **Provisioning Profile** (`.mobileprovision`)
   * **Optional parameters:** Certificate password, custom Bundle Identifier, and custom App Name.
2. **File Processing:** Express handles the multipart form data using `multer`, storing incoming files into temporary storage buffers on disk.
3. **Execution Phase:** The server constructs a system command and executes `zsign` as a child process, passing arguments for the certificate, provisioning profile, password, and output targets.
4. **Response Delivery:** Upon completion, the backend returns a JSON payload containing the build status, app details, and a direct download link or OTA (Over-The-Air) manifest reference for device installation.

---

## Quick Command Reference

### Clone Repository

```bash
git clone https://github.com/debugofhe67/TLSign.git
cd TLSign
```

### Docker Commands (Recommended)

1. Build the Container Image:
```bash
docker build -t tlsign .
```

2. Run the Container in Background:
```bash
docker run -d -p 8080:8080 --name tlsign-app tlsign
```

3. View Real-Time Server Logs:
```bash
docker logs -f tlsign-app
```

4. Stop and Remove Container:
```bash
docker stop tlsign-app && docker rm tlsign-app
```

---

### Local Development Commands (Without Docker)

*Note: Running natively on your host machine requires `zsign` pre-installed and available in your system execution PATH.*

1. Install Dependencies:
```bash
npm install
```

2. Start Express Server:
```bash
npm start
```

---

## Verification and Testing Procedure

1. Open `http://localhost:8080` in a web browser.
2. Prepare valid iOS development files:
   * An unsigned or test `.ipa` archive.
   * A valid `.p12` certificate file.
   * A `.mobileprovision` profile matching the certificate.
3. Fill in the form fields:
   * Select the respective `.ipa`, `.p12`, and `.mobileprovision` files.
   * Enter the corresponding `.p12` password if required.
4. Submit the form by clicking **Sign IPA**.
5. Monitor the console log output on the web page. A successful operation returns confirmation metadata along with the option to retrieve the signed archive.

---

<h2>Licensing Terms</h2>
<p>Copyright © 2026 debugofthe67 (TP67)</p>
<p>This project is free, open-source software released under the <strong>GNU Affero General Public License v3.0 (AGPLv3)</strong>.</p>

<h3>Usage Conditions:</h3>
<ul>
  <li><strong>Build &amp; Host Your Own Signer:</strong> You are free to use, modify, fork, and host this code to power your own IPA signer or distribution utility.</li>
  <li><strong>Must Remain Open Source:</strong> Any modified version, derivative signer, or hosted web service using this code must also be released as open-source under the AGPLv3 license, with full source code made available to its users.</li>
  <li><strong>Attribution Required:</strong> You must retain the original copyright notices and include a copy of the AGPLv3 license.</li>
  <li><strong>No Warranty:</strong> This software is distributed in the hope that it will be useful, but without any warranty.</li>
</ul>

For full details, please review the official [License](https://github.com/Debugofthe67/TLSign/tree/main?tab=License-1-ov-file) file located in the repository.
