import { expect, test } from "@playwright/test";
import { entrar, simularSupabase } from "./simulador";

test.use({ serviceWorkers: "allow" });

test("PWA: manifesto instalável e service worker que não guarda a API (17.3)", async ({
  page,
  browserName,
}) => {
  test.skip(
    browserName !== "chromium",
    "Instalação medida no Chromium; WebKit e Firefox não instalam PWA da mesma forma",
  );
  await simularSupabase(page);
  const manifesto = (await (
    await page.request.get("/manifest.webmanifest")
  ).json()) as { display: string; icons: { sizes: string }[] };
  expect(manifesto.display).toBe("standalone");
  expect(manifesto.icons.map((i) => i.sizes)).toEqual(
    expect.arrayContaining(["192x192", "512x512"]),
  );
  await entrar(page);
  await expect(page.getByRole("heading", { name: /^Olá/ })).toBeVisible();
  await page.waitForFunction(
    () =>
      navigator.serviceWorker.controller !== null ||
      navigator.serviceWorker.ready.then(() => true),
  );
  await page.reload();
  await expect(page.getByRole("heading", { name: /^Olá/ })).toBeVisible();
  const guardados = await page.evaluate(async () => {
    const urls: string[] = [];
    for (const nome of await caches.keys())
      for (const r of await (await caches.open(nome)).keys()) urls.push(r.url);
    return urls;
  });
  expect(guardados.some((u) => u.includes("/assets/"))).toBe(true);
  expect(
    guardados.filter(
      (u) =>
        u.includes("supabase") || u.includes("/rest/") || u.includes("/auth/"),
    ),
  ).toEqual([]);
});
