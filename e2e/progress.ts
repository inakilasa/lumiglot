import type { Page } from "@playwright/test";

/** Writes one stats row per day for the last `days` days straight into IndexedDB (then reload). */
export async function seedStats(page: Page, days: number) {
  await page.evaluate(async (count) => {
    const open = indexedDB.open("lumiglot");
    const db: IDBDatabase = await new Promise((resolve, reject) => {
      open.onsuccess = () => resolve(open.result);
      open.onerror = () => reject(open.error);
    });
    const tx = db.transaction("stats", "readwrite");
    for (let i = 0; i < count; i++) {
      const date = new Date();
      date.setDate(date.getDate() - i);
      const pad = (n: number) => String(n).padStart(2, "0");
      const day = `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
      const watchedSec = i % 4 === 3 ? 0 : (20 + ((i * 17) % 70)) * 60;
      tx.objectStore("stats").put({
        id: `${day}|en|seeded0000`,
        day,
        lang: "en",
        device: "seeded0000",
        watchedSec,
        reviews: i % 3 === 0 ? 12 : 0,
        blindPassed: 4,
        blindAsked: 1,
        spoken: 2,
      });
    }
    await new Promise<void>((resolve) => {
      tx.oncomplete = () => resolve();
    });
    db.close();
  }, days);
  await page.reload();
}
