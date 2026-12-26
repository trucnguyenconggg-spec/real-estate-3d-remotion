/**
 * Automatically fetches 5 real scenic photographs of Phu Yen landmarks
 * via the Wikimedia Commons API (geosearch + search + imageinfo)
 * and saves them to public/images/ with source metadata.
 *
 * Run: node scripts/fetch-wikimedia-images.mjs
 */
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const OUT_DIR = path.resolve(__dirname, "../public/images");
fs.mkdirSync(OUT_DIR, { recursive: true });

const USER_AGENT =
  "PhuYenTravelRouteRemotion/2.0 (https://github.com/trucnguyenconggg-spec/real-estate-3d-remotion; travel map video)";

const TARGETS = [
  {
    id: "mui-dien",
    filename: "mui-dien.jpg",
    coords: [12.8967, 109.4517],
    preferredTitles: [
      "File:Dien Cape Lighthouse.jpg",
      "File:Mui Dien.jpg",
      "File:Mũi Điện (44666807935).jpg",
      "File:Dien Cape.jpg",
    ],
    searchQuery: "Mui Dien Phu Yen",
  },
  {
    id: "thap-nghinh-phong",
    filename: "thap-nghinh-phong.jpg",
    coords: [13.1047, 109.3175],
    preferredTitles: [
      "File:Tuy Hoà beach, Phú Yên.jpg",
      "File:Đường phố ở Tuy Hòa nhìn từ tháp Nghinh Phong.jpg",
      "File:Beach in Tuy Hoa 1.jpg",
      "File:Tuy Hòa nhìn từ núi Nhạn.jpg",
    ],
    searchQuery: "Thap Nghinh Phong Tuy Hoa",
  },
  {
    id: "bai-xep",
    filename: "bai-xep.jpg",
    coords: [13.195, 109.295],
    preferredTitles: [
      "File:Bãi Xép 1.jpg",
      "File:Bãi Xép 2.jpg",
      "File:Bãi Xép 3.jpg",
      "File:Bãi Xép 4.jpg",
    ],
    searchQuery: "Bãi Xép Phú Yên",
  },
  {
    id: "dam-o-loan",
    filename: "dam-o-loan.jpg",
    coords: [13.2786, 109.27],
    preferredTitles: [
      "File:Đầm Ô Loan, An Hiệp, Tuy An, Phú Yên.jpeg",
    ],
    searchQuery: "Đầm Ô Loan Phú Yên",
  },
  {
    id: "ganh-da-dia",
    filename: "ganh-da-dia.jpg",
    coords: [13.3542, 109.2936],
    preferredTitles: [
      "File:Gành Đá Đĩa.jpg",
      "File:Basalt rocks at Gành Đá Đĩa.jpg",
      "File:Gành Đá Đĩa (37804016081).jpg",
      "File:Gành Đá Đĩa - Phú Yên.jpg",
    ],
    searchQuery: "Gành Đá Đĩa Phú Yên",
  },
];

async function fetchJson(url) {
  const res = await fetch(url, { headers: { "User-Agent": USER_AGENT } });
  if (!res.ok) {
    throw new Error(`HTTP ${res.status} for ${url}`);
  }
  return res.json();
}

async function getCandidatesByTitles(titles) {
  if (!titles.length) return [];
  const params = new URLSearchParams({
    action: "query",
    format: "json",
    titles: titles.join("|"),
    prop: "imageinfo",
    iiprop: "url|size|mime|extmetadata",
    iiurlwidth: "1400",
    origin: "*",
  });
  const data = await fetchJson(
    `https://commons.wikimedia.org/w/api.php?${params.toString()}`
  );
  const pages = data?.query?.pages ? Object.values(data.query.pages) : [];
  const results = [];

  for (const page of pages) {
    if (page.missing !== undefined) continue;
    const info = page?.imageinfo?.[0];
    if (!info) continue;
    const mime = (info.mime || "").toLowerCase();
    if (!mime.includes("jpeg") && !mime.includes("jpg") && !mime.includes("png")) {
      continue;
    }
    const width = info.width || 0;
    const height = info.height || 0;
    if (width < 500 || height < 350) continue;

    results.push({
      title: page.title,
      url: info.thumburl || info.url,
      originalUrl: info.url,
      width,
      height,
      aspect: width / height,
      author:
        info.extmetadata?.Artist?.value?.replace(/<[^>]+>/g, "").trim() ||
        "Wikimedia Commons",
      license: info.extmetadata?.LicenseShortName?.value || "CC / Wikimedia",
    });
  }

  // Keep preference order matching titles[]
  const order = new Map(titles.map((t, i) => [t.toLowerCase(), i]));
  results.sort(
    (a, b) =>
      (order.get(a.title.toLowerCase()) ?? 999) -
      (order.get(b.title.toLowerCase()) ?? 999)
  );
  return results;
}

async function discoverViaGeoAndSearch(target) {
  const foundTitles = [...target.preferredTitles];

  // 1. Geosearch Wikimedia Commons near the landmark coordinates
  try {
    const [lat, lng] = target.coords;
    const geoUrl = `https://commons.wikimedia.org/w/api.php?action=query&format=json&list=geosearch&gsnamespace=6&gscoord=${lat}|${lng}&gsradius=4000&gslimit=10&origin=*`;
    const geoData = await fetchJson(geoUrl);
    for (const item of geoData?.query?.geosearch || []) {
      if (/\.(jpe?g|png)$/i.test(item.title) && !foundTitles.includes(item.title)) {
        foundTitles.push(item.title);
      }
    }
  } catch (err) {
    console.warn(`  Geosearch note for ${target.id}: ${err.message}`);
  }

  // 2. Also query Wikimedia Commons search API (best-effort; skips if CirrusSearch is busy)
  try {
    const searchUrl = `https://commons.wikimedia.org/w/api.php?action=query&format=json&list=search&srnamespace=6&srlimit=8&srsearch=${encodeURIComponent(
      target.searchQuery
    )}&origin=*`;
    const searchData = await fetchJson(searchUrl);
    for (const item of searchData?.query?.search || []) {
      if (/\.(jpe?g|png)$/i.test(item.title) && !foundTitles.includes(item.title)) {
        foundTitles.push(item.title);
      }
    }
  } catch {
    // Ignore transient search errors
  }

  return getCandidatesByTitles(foundTitles);
}

async function downloadImage(url, destPath) {
  const res = await fetch(url, { headers: { "User-Agent": USER_AGENT } });
  if (!res.ok) {
    throw new Error(`HTTP ${res.status} downloading ${url}`);
  }
  const buf = Buffer.from(await res.arrayBuffer());
  fs.writeFileSync(destPath, buf);
  return buf.length;
}

async function main() {
  const manifest = {};

  for (const target of TARGETS) {
    console.log(`\nFetching real photo for [${target.id}] via Wikimedia Commons API...`);
    const candidates = await discoverViaGeoAndSearch(target);
    let saved = null;

    for (const cand of candidates) {
      try {
        const dest = path.join(OUT_DIR, target.filename);
        const bytes = await downloadImage(cand.url, dest);
        if (bytes > 20_000) {
          saved = { ...cand, bytes };
          console.log(
            `  ✓ Saved public/images/${target.filename} (${(bytes / 1024).toFixed(1)} KB, ${cand.width}x${cand.height}) <- ${cand.title}`
          );
          break;
        }
      } catch (err) {
        console.warn(`  ! Failed ${cand.title}: ${err.message}`);
      }
    }

    if (!saved) {
      throw new Error(`Unable to download Wikimedia photo for ${target.id}`);
    }

    manifest[target.id] = {
      file: `images/${target.filename}`,
      title: saved.title,
      author: saved.author,
      license: saved.license,
      sourceUrl: saved.originalUrl,
    };
  }

  fs.writeFileSync(
    path.join(OUT_DIR, "wikimedia-sources.json"),
    JSON.stringify(manifest, null, 2)
  );
  console.log("\n✓ All 5 real Wikimedia Commons photos saved to public/images/!");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
