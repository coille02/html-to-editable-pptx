export async function launchChromium() {
  const { chromium } = await import('playwright');
  return chromium.launch({ headless: true, executablePath: process.env.CHROME_PATH || undefined });
}

export const DEVICE_SCALE_FACTORS = Object.freeze([1, 2, 3]);

export function parseDeviceScaleFactor(raw, usage) {
  const factor = DEVICE_SCALE_FACTORS.find((value) => String(value) === raw);
  if (!factor) usage('--device-scale-factor must be 1, 2, or 3.');
  return factor;
}
