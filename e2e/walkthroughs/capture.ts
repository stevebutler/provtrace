import { mkdir } from "node:fs/promises";
import path from "node:path";
import type { Page } from "@playwright/test";

export const WALKTHROUGH_VIEWPORT = { width: 1280, height: 800 } as const;

/** Saves a viewport PNG when CAPTURE_WALKTHROUGH_DIR is configured; no-ops otherwise. */
export async function captureWalkthroughStep(
  page: Page,
  guideSlug: string,
  stepName: string,
): Promise<void> {
  const outputRoot = process.env.CAPTURE_WALKTHROUGH_DIR?.trim();
  if (!outputRoot) return;

  const targetDir = path.join(outputRoot, guideSlug);
  await mkdir(targetDir, { recursive: true });
  await page.screenshot({
    path: path.join(targetDir, `${stepName}.png`),
    fullPage: false,
  });
}
