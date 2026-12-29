# Tablecraft

Tablecraft extracts tabular data from an image, lets you correct the result, and downloads it as an Excel workbook.

## Convert a table

Choose **Convert sample** for an end-to-end example or select, paste or drop one printed English table. Use PNG, JPEG or WebP up to 12 MB, 24 megapixels and 12,000 pixels per side. Crop away surrounding material. Skew, handwriting, merged cells and multiple tables can cause omissions or misplaced values.

Compare against the original. Confirm headers and uncertain cells using the check marks. Edit text directly, undo errors and use **Use headers as data** if the first row is a record. Excel downloads store literal text, including identifiers and prices. Convert numeric columns in your spreadsheet before calculating. CSV and TSV consumers may infer types. Formula-like fields receive a leading apostrophe in those formats.

## Local development and checks

Use Node 24.16.0 and npm. Run each command from the repository root.

```sh
npm ci
npm run dev
```

The development and build scripts stage pinned OCR assets from node_modules in public/ocr. Production needs the entire dist directory.

```sh
npm run lint
npm test
npm run build
npm run e2e
```

Local Playwright uses installed Chrome. CI installs Chromium. Set TABLECRAFT_URL to an existing staging origin to test a deployed build. The benchmark generates 30 synthetic images. Each of three image styles has five baseline and five comparison cases. The clean groups require at least 95% exact cell matches and correct dimensions. Angled results are diagnostic. The comparison cases have been observed during development, so fresh pilot images are still required.

## Run with Docker

Install [Docker Desktop for Windows](https://docs.docker.com/desktop/setup/install/windows-install/),
start it, and wait until its engine is running. Open PowerShell in the project
folder and verify the engine is available:

```bash
docker info
```

Then build and start the app:

```bash
docker compose up --build -d
```

Open [http://localhost:8080](http://localhost:8080). Confirm the app container
is healthy with:

```bash
docker compose ps
docker compose logs -f tablecraft
```

Stop the app with `docker compose down`. The image is built in a separate
Node.js stage; the running container serves only the production files using
unprivileged Nginx. The health check is available at `/healthz`.

## Publish on an Ubuntu VPS with Docker

This deployment uses Caddy to provide HTTPS automatically. You need an Ubuntu
24.04 VPS with a public IPv4 address, a domain name you control, and access to
the domain's DNS settings. The VPS must be able to reach GitHub to clone a
public repository; for a private repository, configure a deploy key first.

1. Commit and push the changes to the `main` branch from PowerShell in the
   project folder. Do not commit `.env`; it contains the domain-specific
   server setting and is ignored by Git:

   ```powershell
   git add -A
   git commit -m "Add Docker deployment"
   git push origin main
   ```
2. In your DNS provider, create an `A` record for your domain (and optionally
   `www`) pointing to the VPS IPv4 address. Remove any incorrect `AAAA` record
   unless the VPS has working IPv6.
3. In the VPS provider's firewall, allow inbound SSH (`22/tcp`), HTTP
   (`80/tcp`), and HTTPS (`443/tcp` and `443/udp`). If using UFW, run these
   commands on the VPS, allowing SSH before enabling the firewall:

   ```bash
   sudo ufw allow OpenSSH
   sudo ufw allow 80/tcp
   sudo ufw allow 443/tcp
   sudo ufw allow 443/udp
   sudo ufw enable
   ```

4. SSH into the VPS and install Docker Engine and the Compose plugin from
   [Docker's official Ubuntu repository](https://docs.docker.com/engine/install/ubuntu/):

   ```bash
   sudo apt-get update
   sudo apt-get install ca-certificates curl
   sudo install -m 0755 -d /etc/apt/keyrings
   sudo curl -fsSL https://download.docker.com/linux/ubuntu/gpg -o /etc/apt/keyrings/docker.asc
   sudo chmod a+r /etc/apt/keyrings/docker.asc
   sudo tee /etc/apt/sources.list.d/docker.sources > /dev/null <<EOF
Types: deb
URIs: https://download.docker.com/linux/ubuntu
Suites: $(. /etc/os-release && echo "\${UBUNTU_CODENAME:-$VERSION_CODENAME}")
Components: stable
Signed-By: /etc/apt/keyrings/docker.asc
EOF
   sudo apt-get update
   sudo apt-get install docker-ce docker-ce-cli containerd.io docker-buildx-plugin docker-compose-plugin
   sudo systemctl enable --now docker
   sudo docker run hello-world
   ```

5. Clone the pushed repository and enter its folder:

   ```bash
   git clone https://github.com/piyush072005/Image-to-excel-sheet.git
   cd Image-to-excel-sheet
   ```

6. Create the private environment file and set the real domain:

   ```bash
   cp .env.example .env
   nano .env
   ```

   Replace `your-domain.example` with the domain from step 2, save, and exit.
   The `.env` file is ignored by Git. To serve both the root domain and
   `www`, set `DOMAIN=example.com, www.example.com` and create DNS records
   for both names.
7. Set RELEASE_TAG in .env to a unique version such as the short Git commit. Build and start the application and HTTPS proxy:

   ```bash
   sudo docker compose --profile public up --build -d
   ```

8. Check container health and logs:

   ```bash
   sudo docker compose ps
   sudo docker compose logs --tail=100 tablecraft caddy
   ```

   Both services should be running and `tablecraft` should show `healthy`.
   Caddy needs the DNS records to resolve to the VPS and ports 80/443 to be
   reachable before it can obtain a trusted certificate.
9. Verify the public HTTPS address:

   ```bash
   curl -I https://your-domain.example
   curl -fsS https://your-domain.example/healthz
   ```

   The first request should return HTTP 200, and the health endpoint should
   print `ok`. Then open the HTTPS address in a browser and test image upload,
   OCR, table editing, and export.
10. To deploy later changes, SSH into the VPS, enter the repository folder,
    retain the previous tag, update RELEASE_TAG in .env, and build the next version:

    ```bash
    git pull
    sudo docker compose --profile public up --build -d
    ```

The app container is only published on the VPS loopback interface; public
traffic reaches it through Caddy on HTTPS. Caddy's certificate data is stored
in named Docker volumes, so it survives container rebuilds. Caddy obtains and
renews trusted HTTPS certificates automatically when DNS and firewall settings
are correct; see the [Caddy reverse proxy guide](https://caddyserver.com/docs/quick-starts/reverse-proxy).


## Operations and privacy

Retain the last healthy local image. For rollback, restore its RELEASE_TAG in .env and run `docker compose --profile public up -d --no-build --pull never`. Check /healthz and run the browser checks against the HTTPS origin. Keep Caddy certificate volumes. Set the GitHub Actions repository variable TABLECRAFT_URL to that origin without a trailing slash to enable six-hourly health and synthetic conversion checks. Verify failure notifications reach the release owner.

Image recognition and workbook creation run in the tab. The app serves its own OCR worker, core and English model. Browser caches can retain those assets. Hosting infrastructure can log requests. Refresh clears the session. Downloading or copying creates a separate copy under the user's control. Report problems via repository Issues with browser version, format and reproduction steps. Use synthetic examples and omit private documents.

Bundled components include React (MIT), Lucide (ISC), Tesseract.js and Tesseract.js-core (Apache-2.0), the English data package @tesseract.js-data/eng (MIT package), image-size (MIT) and write-excel-file (MIT). See the locked package versions and upstream license files for full terms.
