# Tablecraft

Tablecraft extracts tabular data from an image, lets you correct the result, and downloads it as an Excel workbook.

Currently, two official plugins are available:

- [@vitejs/plugin-react](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react) uses [Oxc](https://oxc.rs)
- [@vitejs/plugin-react-swc](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react-swc) uses [SWC](https://swc.rs/)

## React Compiler

The React Compiler is not enabled on this template because of its impact on dev & build performances. To add it, see [this documentation](https://react.dev/learn/react-compiler/installation).

## Expanding the Oxlint configuration

If you are developing a production application, we recommend enabling type-aware lint rules by installing `oxlint-tsgolint` and editing `.oxlintrc.json`:

```json
{
  "$schema": "./node_modules/oxlint/configuration_schema.json",
  "plugins": ["react", "typescript", "oxc"],
  "options": {
    "typeAware": true
  },
  "rules": {
    "react/rules-of-hooks": "error",
    "react/only-export-components": ["warn", { "allowConstantExport": true }]
  }
}
```

See the [Oxlint rules documentation](https://oxc.rs/docs/guide/usage/linter/rules) for the full list of rules and categories.

## Run Tablecraft

```bash
npm install
npm run dev
```

Run `npm run lint` and `npm run build` before deploying.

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
7. Build and start the application and HTTPS proxy:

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
    pull the pushed branch, and rebuild:

    ```bash
    git pull
    sudo docker compose --profile public up --build -d
    ```

The app container is only published on the VPS loopback interface; public
traffic reaches it through Caddy on HTTPS. Caddy's certificate data is stored
in named Docker volumes, so it survives container rebuilds. Caddy obtains and
renews trusted HTTPS certificates automatically when DNS and firewall settings
are correct; see the [Caddy reverse proxy guide](https://caddyserver.com/docs/quick-starts/reverse-proxy).

## Extraction and privacy

Images are validated and previewed locally. Tesseract.js performs OCR in the browser, then recognized words are grouped by their bounding boxes into lines and cells. Low-confidence cells are highlighted for review, and the edited table is exported with `xlsx` to `.xlsx`, CSV, or tab-separated clipboard text.

The first OCR run downloads the English language model from Tesseract.js's runtime source. Image data is processed in this browser and is not sent to an application server. No API keys are required.

## Supported input and limitations

PNG, JPEG, WEBP, and TIFF images up to 12 MB are supported. Clear, front-facing images with visible row and column spacing produce the best results. Complex merged cells, rotated documents, handwriting, and multiple unrelated tables may require manual correction. This is a browser OCR and geometry-based extractor, not a custom trained model.
