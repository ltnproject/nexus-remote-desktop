// Dev-only visual QA harness. Renders key screens to /tmp/nexus-shots.
// Usage: node scripts/qa-shots.mjs [baseUrl]
import { chromium } from "playwright";
import { mkdir } from "node:fs/promises";

const base = process.argv[2] ?? "http://localhost:4173/";
const outDir = "/tmp/nexus-shots";
await mkdir(outDir, { recursive: true });

const browser = await chromium.launch();
const errors = [];

async function shoot(name, viewport, steps) {
  const context = await browser.newContext({ viewport, deviceScaleFactor: 2, reducedMotion: "reduce" });
  const page = await context.newPage();
  page.on("pageerror", (error) => errors.push(`${name}: ${error.message}`));
  page.on("console", (message) => {
    if (message.type() === "error") errors.push(`${name} console: ${message.text()}`);
  });
  await page.goto(base, { waitUntil: "networkidle" });
  await page.waitForTimeout(400);
  if (steps) await steps(page);
  await page.waitForTimeout(300);
  await page.screenshot({ path: `${outDir}/${name}.png` });
  await context.close();
}

const desktop = { width: 1080, height: 780 };
const phone = { width: 390, height: 844 };

await shoot("home", desktop);
await shoot("home-phone", phone);
await shoot("devices", desktop, async (page) => {
  await page.getByRole("navigation").getByRole("button", { name: "Devices" }).click();
});
await shoot("history", desktop, async (page) => {
  await page.getByRole("navigation").getByRole("button", { name: "History" }).click();
});
await shoot("settings", desktop, async (page) => {
  await page.getByRole("navigation").getByRole("button", { name: "Settings" }).click();
});
await shoot("pairing", desktop, async (page) => {
  await page.getByRole("button", { name: "Connect to Gaming PC" }).click();
});
await shoot("viewer", desktop, async (page) => {
  await page.getByRole("button", { name: "Connect to Gaming PC" }).click();
  await page.getByRole("button", { name: /Approve & connect/ }).click();
  await page.waitForTimeout(3200);
});
await shoot("viewer-phone", phone, async (page) => {
  await page.getByRole("button", { name: "Connect to Gaming PC" }).click();
  await page.getByRole("button", { name: /Approve & connect/ }).click();
  await page.waitForTimeout(3200);
});

await browser.close();
console.log(errors.length ? `issues:\n${errors.join("\n")}` : "no console or page errors");
