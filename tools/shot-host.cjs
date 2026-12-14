// Screenshots the guide page (sidebar + app) at given host hashes. Usage: node tools/shot-host.cjs <outDir> <hash> [<hash> ...]
const path = require("path"), fs = require("fs");
const pw = process.env.PW || path.join(process.env.LOCALAPPDATA, "npm-cache/_npx/9833c18b2d85bc59/node_modules/playwright-core");
const { chromium } = require(pw);
const base = path.join(process.env.USERPROFILE, "AppData/Local/ms-playwright/chromium_headless_shell-1228");
const exe = path.join(base, fs.readdirSync(base).find((d) => fs.existsSync(path.join(base, d, "chrome-headless-shell.exe"))), "chrome-headless-shell.exe");
const [out, ...hashes] = process.argv.slice(2);
(async () => {
  const browser = await chromium.launch({ executablePath: exe });
  fs.mkdirSync(out, { recursive: true });
  for (const [i, h] of hashes.entries()) {
    const page = await browser.newPage({ viewport: { width: 1600, height: 960 } });
    await page.goto("http://127.0.0.1:4795/index.html#" + h);
    await page.waitForSelector(".cover", { state: "detached", timeout: 20000 }).catch(() => {});
    await page.waitForTimeout(1500);
    await page.screenshot({ path: path.join(out, `host-${i}.png`) });
    await page.close();
  }
  await browser.close();
})();
