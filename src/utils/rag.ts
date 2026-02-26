import * as pdfjsLib from 'pdfjs-dist';
import { PDFDocument, rgb, StandardFonts } from 'pdf-lib';

// @ts-ignore
import pdfjsWorker from 'pdfjs-dist/build/pdf.worker.mjs?url';

// Configurar el worker de PDF.js
pdfjsLib.GlobalWorkerOptions.workerSrc = pdfjsWorker;

interface RagResult {
  totalLlamadas: number;
  totalAtendidas20: number;
  sla: number;
  modifiedPdfBytes: Uint8Array;
}

export async function rag(file: File): Promise<RagResult> {
  const arrayBuffer = await file.arrayBuffer();

  // 1. Extraer texto usando PDF.js
  const loadingTask = pdfjsLib.getDocument({ data: arrayBuffer.slice(0) });
  const pdf = await loadingTask.promise;

  // Procesar todas las páginas
  const allBlocks: { text: string; x: number; y: number; w: number; h: number; page: number }[] = [];

  for (let pageNum = 1; pageNum <= pdf.numPages; pageNum++) {
    const page = await pdf.getPage(pageNum);
    const textContent = await page.getTextContent();

    textContent.items.forEach((item: any) => {
      const text = item.str.trim();
      if (text === '') return;
      const x = item.transform[4];
      const y = item.transform[5];
      allBlocks.push({ text, x, y, w: item.width, h: item.height, page: pageNum });
    });
  }

  // ── 3. Dos pasadas para robustez ──
  // El problema: cuando Abandonadas=0 no se extrae como token, el índice
  // posicional se desplaza y nums[3] apunta a la columna equivocada.
  // Solución: calibrar la X de la columna <20s desde filas "limpias"
  // (donde nums[3] ≤ nums[0], constraint físicamente válido),
  // y luego buscar por X de referencia en TODAS las filas.

  const Y_ROW_TOL = 8; // pts de tolerancia vertical para "misma fila"
  const X_TOL = 10; // pts de tolerancia horizontal para "misma columna"

  // Función auxiliar: obtener enteros de la fila de un skill, ordenados por X
  const getRowNums = (skill: typeof allBlocks[0]) =>
    allBlocks
      .filter(b =>
        b.page === skill.page &&
        Math.abs(b.y - skill.y) <= Y_ROW_TOL &&
        /^\d+$/.test(b.text)
      )
      .sort((a, b) => a.x - b.x);

  const skillNameBlocks = allBlocks.filter(b => /^[sS][kK]_GBT/i.test(b.text));

  console.log('=== DEBUG RAG ===');
  console.log('Skills sk_GBT encontrados:', skillNameBlocks.length);

  if (skillNameBlocks.length === 0) {
    throw new Error('No se encontraron skills sk_GBT en el PDF.');
  }

  // ── Sumar columnas con lógica adaptativa ──
  // El PDF a veces no extrae "0" como token cuando Abandonadas=0,
  // lo que desplaza los índices. Detectamos esto comparando Entrantes vs Atendidas:
  //   - Fila normal (5 nums): [Ent, Ate, Aba, <20, >21] → <20 en idx 3
  //   - Aba=0 faltante (4 nums, Ate=Ent): [Ent, Ent, <20, >21] → <20 en idx 2
  //   - Aba=0 faltante (4 nums, Ate≠Ent): [Ent, Ate, <20, >21] → <20 en idx 2
  //   - Aba=0 Y >21=0 faltantes (3 nums): [Ent, Ate, <20] → <20 en idx 2
  let totalLlamadas = 0;
  let totalAtendidas20 = 0;

  for (const skill of skillNameBlocks) {
    const nums = getRowNums(skill);
    if (nums.length < 2) continue;

    const entrantes = parseInt(nums[0].text, 10);
    let atend20 = 0;

    if (nums.length >= 5) {
      // Fila completa: Aba está presente → usar índice 3
      atend20 = parseInt(nums[3].text, 10);
    } else if (nums.length === 4) {
      // Puede ser [Ent, Ate, Aba, <20] (>21=0 faltante) → idx 3
      // o        [Ent, Ate, <20, >21] (Aba=0 faltante)  → idx 2
      // Si idx 2 + idx 3 ≈ Atendidas (idx 1), Aba está presente y <20 es idx 3
      const ate = parseInt(nums[1].text, 10);
      const v2 = parseInt(nums[2].text, 10);
      const v3 = parseInt(nums[3].text, 10);
      if (v2 + v3 <= ate + 1) {
        // Parecen Aba + <20 con >21=0 ausente → <20 en idx 3
        atend20 = v3;
      } else {
        // Aba=0 ausente, nums es [Ent, Ate, <20, >21] → <20 en idx 2
        atend20 = v2;
      }
    } else {
      // 3 nums: [Ent, Ate, <20] con Aba=0 y >21=0 ambos ausentes
      atend20 = parseInt(nums[2].text, 10);
    }

    // Validación: <20s no puede superar Entrantes
    if (atend20 > entrantes) atend20 = 0;

    totalLlamadas += entrantes;
    totalAtendidas20 += atend20;

    console.log(`  p${skill.page} [${skill.text}] Entrantes=${entrantes} | <20s=${atend20} | nums: ${nums.map(n => `${n.text}@x${Math.round(n.x)}`).join(', ')}`);
  }

  console.log('═══ TOTAL Llamadas Entrantes :', totalLlamadas);
  console.log('═══ TOTAL Atendidas <20s     :', totalAtendidas20);

  if (totalLlamadas === 0) {
    throw new Error('Total = 0. Abre F12 → Console para ver el detalle.');
  }

  // ── Calcular SLA ──
  const sla = (totalAtendidas20 / totalLlamadas) * 100;
  console.log('═══ SLA:', sla.toFixed(2) + '%');




  // 5. Editar el PDF usando pdf-lib para agregar los resultados
  const pdfDoc = await PDFDocument.load(arrayBuffer);
  const pages = pdfDoc.getPages();
  const firstPage = pages[0];
  const { width, height } = firstPage.getSize();

  const helveticaFont = await pdfDoc.embedFont(StandardFonts.Helvetica);
  const helveticaBold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);

  // ── Panel de resultados – esquina superior derecha (blanco y negro) ──
  const PW = 255;
  const PH = 90;
  const PX = width - PW - 12;
  const PY = height - PH - 12;

  const titleBarH = 22;
  const colW = PW / 3;

  // Fondo blanco con borde negro fino
  firstPage.drawRectangle({
    x: PX, y: PY,
    width: PW, height: PH,
    color: rgb(1, 1, 1),
    borderColor: rgb(0, 0, 0),
    borderWidth: 0.8,
  });

  // Barra de título gris oscuro
  firstPage.drawRectangle({
    x: PX, y: PY + PH - titleBarH,
    width: PW, height: titleBarH,
    color: rgb(0.25, 0.25, 0.25),
  });

  firstPage.drawText('RESUMEN DE LLAMADAS', {
    x: PX + 10,
    y: PY + PH - titleBarH + 7,
    size: 8,
    font: helveticaBold,
    color: rgb(1, 1, 1),
  });

  // Separadores verticales entre columnas (gris claro)
  const sepY1 = PY;
  const sepY2 = PY + PH - titleBarH;
  firstPage.drawLine({
    start: { x: PX + colW, y: sepY1 },
    end: { x: PX + colW, y: sepY2 },
    color: rgb(0.75, 0.75, 0.75),
    thickness: 0.6,
  });
  firstPage.drawLine({
    start: { x: PX + colW * 2, y: sepY1 },
    end: { x: PX + colW * 2, y: sepY2 },
    color: rgb(0.75, 0.75, 0.75),
    thickness: 0.6,
  });

  // Coordenadas de columnas y filas
  const c1X = PX + 6;
  const c2X = PX + colW + 6;
  const c3X = PX + colW * 2 + 4;
  const labelY = PY + PH - titleBarH - 13;
  const valY = PY + 14;

  // ── Col 1: TTL LLAMADAS ──
  firstPage.drawText('TTL LLAMADAS', {
    x: c1X, y: labelY, size: 6.5,
    font: helveticaBold, color: rgb(0.45, 0.45, 0.45),
  });
  firstPage.drawText(totalLlamadas.toLocaleString(), {
    x: c1X, y: valY, size: 17,
    font: helveticaBold, color: rgb(0, 0, 0),
  });

  // ── Col 2: LLAMADAS <=20s ──
  firstPage.drawText('LLAMADAS <=20s', {
    x: c2X, y: labelY, size: 6.5,
    font: helveticaBold, color: rgb(0.45, 0.45, 0.45),
  });
  firstPage.drawText(totalAtendidas20.toLocaleString(), {
    x: c2X, y: valY, size: 17,
    font: helveticaBold, color: rgb(0, 0, 0),
  });

  // ── Col 3: SLA (recuadro negro, texto negro) ──
  firstPage.drawText('SLA', {
    x: c3X + 18, y: labelY, size: 6.5,
    font: helveticaBold, color: rgb(0.45, 0.45, 0.45),
  });

  const slaText = `${sla.toFixed(2)}%`;
  const badgeW = 62;
  const badgeH = 22;
  const badgeX = c3X + 2;
  const badgeY = valY - 2;
  const slaFontSz = 12;

  // Recuadro gris claro con borde negro
  firstPage.drawRectangle({
    x: badgeX, y: badgeY,
    width: badgeW, height: badgeH,
    color: rgb(0.92, 0.92, 0.92),
    borderColor: rgb(0, 0, 0),
    borderWidth: 0.8,
  });

  firstPage.drawText(slaText, {
    x: badgeX + 5,
    y: badgeY + (badgeH - slaFontSz) / 2 + 1,
    size: slaFontSz,
    font: helveticaBold,
    color: rgb(0, 0, 0),
  });

  const modifiedPdfBytes = await pdfDoc.save();

  return {
    totalLlamadas,
    totalAtendidas20,
    sla,
    modifiedPdfBytes
  };
}
