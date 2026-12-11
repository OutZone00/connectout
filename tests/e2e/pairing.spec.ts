import { expect, test } from "@playwright/test";

test("a desktop and mobile browser pair using a one-time code and matching fingerprint", async ({ browser, baseURL }) => {
  const desktopContext = await browser.newContext({ baseURL });
  const mobileContext = await browser.newContext({
    baseURL,
    ...{
      viewport: { width: 390, height: 844 },
      screen: { width: 390, height: 844 },
      deviceScaleFactor: 3,
      isMobile: true,
      hasTouch: true,
      userAgent: "Mozilla/5.0 (Linux; Android 14; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Mobile Safari/537.36",
    },
  });

  try {
    const desktop = await desktopContext.newPage();
    const mobile = await mobileContext.newPage();

    await desktop.goto("/onboarding");
    await desktop.getByRole("button", { name: "Create pairing code" }).click();
    const code = (await desktop.getByTestId("pair-code").innerText()).trim();
    expect(code).toMatch(/^\d{6}$/);

    const pairingUrl = await desktop.getByTestId("pairing-url").innerText();
    const parsedPairingUrl = new URL(pairingUrl);
    expect(`${parsedPairingUrl.origin}${parsedPairingUrl.pathname}`).toBe(`${baseURL}/companion`);
    expect(new URLSearchParams(parsedPairingUrl.hash.slice(1)).get("pair")).toMatch(/^[A-Za-z0-9_-]+$/);

    await mobile.goto("/companion");
    await mobile.getByLabel("Device name").fill("E2E phone");
    await mobile.getByLabel("Six-digit pairing code").fill(code);
    await mobile.getByRole("button", { name: "Pair", exact: true }).click();
    await expect(mobile.getByText("Waiting for desktop approval")).toBeVisible();
    await expect(desktop.getByText("Compare the fingerprint on both screens")).toBeVisible();

    const desktopFingerprint = (await desktop.getByTestId("pair-fingerprint").innerText()).trim();
    const mobileFingerprint = (await mobile.getByTestId("companion-fingerprint").innerText()).trim();
    expect(desktopFingerprint).toBe(mobileFingerprint);

    await desktop.getByLabel("Name this phone").fill("E2E test phone");
    await desktop.getByRole("button", { name: "Approve paired phone" }).click();
    await expect(desktop.getByText("Phone paired", { exact: true })).toBeVisible();
    await expect(mobile.getByText("Phone paired", { exact: true })).toBeVisible();

    await desktop.goto("/app/overview");
    await expect(desktop.getByText("E2E test phone")).toBeVisible();
    await expect(desktop.getByText("Connected", { exact: true })).toBeVisible({ timeout: 15_000 });

    await desktop.goto("/app/settings");
    await desktop.getByRole("button", { name: "Revoke", exact: true }).click();
    await desktop.getByRole("alertdialog", { name: "Confirm device revocation" }).getByRole("button", { name: "Revoke device" }).click();
    await expect(desktop.getByText("No paired devices.", { exact: false })).toBeVisible();
  } finally {
    await mobileContext.close();
    await desktopContext.close();
  }
});

test("a previously paired phone can pair again after revocation", async ({ browser, baseURL }) => {
  const desktopContext = await browser.newContext({ baseURL });
  const mobileContext = await browser.newContext({ baseURL });

  try {
    const desktop = await desktopContext.newPage();
    const mobile = await mobileContext.newPage();
    await desktop.goto("/onboarding");
    await mobile.goto("/companion");

    const pairAndApprove = async () => {
      await desktop.getByRole("button", { name: "Create pairing code" }).click();
      const code = (await desktop.getByTestId("pair-code").innerText()).trim();
      await mobile.goto("/companion");
      await mobile.getByLabel("Six-digit pairing code").fill(code);
      await mobile.getByRole("button", { name: "Pair", exact: true }).click();
      await expect(mobile.getByText("Waiting for desktop approval")).toBeVisible();
      await expect(desktop.getByText("Compare the fingerprint on both screens")).toBeVisible();
      const desktopFingerprint = (await desktop.getByTestId("pair-fingerprint").innerText()).trim();
      const mobileFingerprint = (await mobile.getByTestId("companion-fingerprint").innerText()).trim();
      expect(desktopFingerprint).toBe(mobileFingerprint);
      await desktop.getByRole("button", { name: "Approve paired phone" }).click();
      await expect(desktop.getByText("Phone paired", { exact: true })).toBeVisible();
      await expect(mobile.getByText("Phone paired", { exact: true })).toBeVisible();
    };

    await pairAndApprove();
    await desktop.goto("/app/settings");
    await desktop.getByRole("button", { name: "Revoke", exact: true }).click();
    await desktop.getByRole("alertdialog", { name: "Confirm device revocation" }).getByRole("button", { name: "Revoke device" }).click();
    await expect(desktop.getByText("No paired devices.", { exact: false })).toBeVisible();

    await desktop.goto("/onboarding");
    await pairAndApprove();
  } finally {
    await mobileContext.close();
    await desktopContext.close();
  }
});

test("a pairing code cannot be claimed in the same browser profile", async ({ browser, baseURL }) => {
  const context = await browser.newContext({ baseURL });

  try {
    const desktop = await context.newPage();
    const companion = await context.newPage();
    await desktop.goto("/onboarding");
    await desktop.getByRole("button", { name: "Create pairing code" }).click();
    const code = (await desktop.getByTestId("pair-code").innerText()).trim();

    await companion.goto("/companion");
    await companion.getByLabel("Six-digit pairing code").fill(code);
    await companion.getByRole("button", { name: "Pair", exact: true }).click();
    await expect(companion.getByRole("alert")).toHaveText(
      "Open the code on a different device or browser profile.",
    );
  } finally {
    await context.close();
  }
});

test("the public pairing URL opens the phone companion and claims the QR token", async ({ browser, baseURL }) => {
  const desktopContext = await browser.newContext({ baseURL });
  const mobileContext = await browser.newContext({
    baseURL,
    viewport: { width: 390, height: 844 },
    screen: { width: 390, height: 844 },
    deviceScaleFactor: 3,
    isMobile: true,
    hasTouch: true,
    userAgent: "Mozilla/5.0 (Linux; Android 14; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Mobile Safari/537.36",
  });

  try {
    const desktop = await desktopContext.newPage();
    const mobile = await mobileContext.newPage();
    await desktop.goto("/onboarding");
    await desktop.getByRole("button", { name: "Create pairing code" }).click();
    const pairingUrl = (await desktop.getByTestId("pairing-url").innerText()).trim();

    await mobile.goto(pairingUrl);
    await expect(mobile.getByText("Waiting for desktop approval")).toBeVisible();
    await expect(desktop.getByText("Compare the fingerprint on both screens")).toBeVisible();
    const desktopFingerprint = (await desktop.getByTestId("pair-fingerprint").innerText()).trim();
    const mobileFingerprint = (await mobile.getByTestId("companion-fingerprint").innerText()).trim();
    expect(desktopFingerprint).toBe(mobileFingerprint);

    await desktop.getByRole("button", { name: "Approve paired phone" }).click();
    await expect(desktop.getByText("Phone paired", { exact: true })).toBeVisible();
    await expect(mobile.getByText("Phone paired", { exact: true })).toBeVisible();
  } finally {
    await mobileContext.close();
    await desktopContext.close();
  }
});
