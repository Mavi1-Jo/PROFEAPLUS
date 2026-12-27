/**
 * PROFEA-968: compara las capturas de pantalla con las de la version anterior.
 *
 *   node scripts/comparar-capturas.mjs <carpeta-anterior> <carpeta-actual> <carpeta-salida>
 *
 * Escribe <salida>/comparacion.md y, por cada captura que cambio, una imagen con
 * antes | ahora | diferencias (en rojo). Informa, no falla: un cambio de pantalla
 * puede ser intencionado y lo decide quien revisa. No usa dependencias nuevas: la
 * comparacion la hace el navegador de pruebas en un canvas.
 */
import { chromium } from "@playwright/test";
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const [anterior, actual, salida] = process.argv.slice(2);
if (!anterior || !actual || !salida) {
  console.error("Uso: node scripts/comparar-capturas.mjs <anterior> <actual> <salida>");
  process.exit(2);
}

const pngs = (dir) => (existsSync(dir) ? readdirSync(dir).filter((f) => f.endsWith(".png")) : []);
const dataUrl = (path) => `data:image/png;base64,${readFileSync(path).toString("base64")}`;

const antes = pngs(anterior);
const ahora = pngs(actual);
mkdirSync(salida, { recursive: true });

const browser = await chromium.launch(
  process.env.PLAYWRIGHT_CHROMIUM_PATH ? { executablePath: process.env.PLAYWRIGHT_CHROMIUM_PATH } : {}
);
const page = await browser.newPage();
const filas = [];

for (const nombre of [...new Set([...antes, ...ahora])].sort()) {
  if (!antes.includes(nombre)) {
    filas.push([nombre, "nueva (no estaba en la versión anterior)"]);
    continue;
  }
  if (!ahora.includes(nombre)) {
    filas.push([nombre, "falta (estaba en la versión anterior)"]);
    continue;
  }
  const r = await page.evaluate(
    async ([a, b]) => {
      const cargar = async (src) => {
        const img = new Image();
        img.src = src;
        await img.decode();
        return img;
      };
      const [ia, ib] = await Promise.all([cargar(a), cargar(b)]);
      const w = Math.max(ia.width, ib.width);
      const h = Math.max(ia.height, ib.height);
      const pixeles = (img) => {
        const c = new OffscreenCanvas(w, h);
        const ctx = c.getContext("2d");
        ctx.drawImage(img, 0, 0);
        return ctx.getImageData(0, 0, w, h);
      };
      const da = pixeles(ia);
      const db = pixeles(ib);
      const lienzo = document.createElement("canvas");
      lienzo.width = w * 3;
      lienzo.height = h;
      const ctx = lienzo.getContext("2d");
      ctx.drawImage(ia, 0, 0);
      ctx.drawImage(ib, w, 0);
      // Tercer panel: la version actual atenuada con los pixeles distintos en rojo.
      const marca = ctx.createImageData(w, h);
      let distintos = 0;
      for (let i = 0; i < da.data.length; i += 4) {
        // Tolerancia por canal: el suavizado de letras no es un cambio de pantalla.
        const cambia = [0, 1, 2, 3].some((k) => Math.abs(da.data[i + k] - db.data[i + k]) > 16);
        if (cambia) distintos++;
        marca.data[i] = cambia ? 220 : 255 - (255 - db.data[i]) / 4;
        marca.data[i + 1] = cambia ? 0 : 255 - (255 - db.data[i + 1]) / 4;
        marca.data[i + 2] = cambia ? 0 : 255 - (255 - db.data[i + 2]) / 4;
        marca.data[i + 3] = 255;
      }
      ctx.putImageData(marca, w * 2, 0);
      const mismoTamano = ia.width === ib.width && ia.height === ib.height;
      return {
        distintos,
        total: w * h,
        mismoTamano,
        tamanos: `${ia.width}×${ia.height} → ${ib.width}×${ib.height}`,
        imagen: distintos || !mismoTamano ? lienzo.toDataURL("image/png") : null,
      };
    },
    [dataUrl(join(anterior, nombre)), dataUrl(join(actual, nombre))]
  );
  if (!r.imagen) {
    filas.push([nombre, "igual"]);
    continue;
  }
  writeFileSync(join(salida, `dif-${nombre}`), Buffer.from(r.imagen.split(",")[1], "base64"));
  const porcentaje = ((100 * r.distintos) / r.total).toFixed(2);
  filas.push([nombre, `cambió: ${porcentaje} % de los píxeles${r.mismoTamano ? "" : ` (tamaño ${r.tamanos})`}`]);
}
await browser.close();

const cambios = filas.filter(([, estado]) => estado !== "igual").length;
const resumen = antes.length
  ? `${cambios} de ${filas.length} capturas cambiaron respecto de la versión anterior.`
  : "No hay capturas de una versión anterior con las que comparar.";
const md = [resumen, "", "| Captura | Resultado |", "| --- | --- |", ...filas.map(([n, e]) => `| ${n} | ${e} |`), ""].join("\n");
writeFileSync(join(salida, "comparacion.md"), md);
console.log(md);
