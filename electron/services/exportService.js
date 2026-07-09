const fs = require("fs");
const { dialog } = require("electron");
const ExcelJS = require("exceljs");
const PDFDocument = require("pdfkit");

// ===== CSV (unchanged) =====
function toCSV(data, columns) {
  const header = columns.map(c => `"${c.label}"`).join(",");
  const rows = data.map(row =>
    columns.map(c => {
      const value = row[c.key];
      return `"${String(value ?? "").replace(/"/g, '""')}"`;
    }).join(",")
  );
  return [header, ...rows].join("\n");
}

async function exportCSV(data, columns, defaultFileName) {
  const csvString = toCSV(data, columns);

  const { filePath } = await dialog.showSaveDialog({
    title: "Export Report",
    defaultPath: defaultFileName,
    filters: [{ name: "CSV files", extensions: ["csv"] }]
  });

  if (!filePath) return null;

  fs.writeFileSync(filePath, csvString, "utf-8");
  return filePath;
}

// ===== EXCEL =====
async function exportExcel(data, columns, defaultFileName, sheetTitle = "Report") {
  const { filePath } = await dialog.showSaveDialog({
    title: "Export Report",
    defaultPath: defaultFileName.replace(/\.csv$/i, ".xlsx"),
    filters: [{ name: "Excel files", extensions: ["xlsx"] }]
  });

  if (!filePath) return null;

  const workbook = new ExcelJS.Workbook();
  workbook.creator = "Dream Inventory App";
  workbook.created = new Date();

  const sheet = workbook.addWorksheet(sheetTitle.slice(0, 31)); // Excel sheet name limit

  sheet.columns = columns.map(c => ({
    header: c.label,
    key: c.key,
    width: Math.max(c.label.length + 4, 14)
  }));

  // Style header row
  sheet.getRow(1).eachCell(cell => {
    cell.font = { bold: true, color: { argb: "FFFFFFFF" } };
    cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF2E5FAC" } };
    cell.alignment = { vertical: "middle" };
  });

  data.forEach(row => {
    const rowData = {};
    columns.forEach(c => { rowData[c.key] = row[c.key] ?? ""; });
    sheet.addRow(rowData);
  });

  sheet.autoFilter = { from: { row: 1, column: 1 }, to: { row: 1, column: columns.length } };
  sheet.views = [{ state: "frozen", ySplit: 1 }];

  await workbook.xlsx.writeFile(filePath);
  return filePath;
}

// ===== PDF =====
async function exportPDF(data, columns, defaultFileName, reportTitle = "Report") {
  const { filePath } = await dialog.showSaveDialog({
    title: "Export Report",
    defaultPath: defaultFileName.replace(/\.csv$/i, ".pdf"),
    filters: [{ name: "PDF files", extensions: ["pdf"] }]
  });

  if (!filePath) return null;

  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ margin: 40, size: "A4", layout: columns.length > 5 ? "landscape" : "portrait" });
    const stream = fs.createWriteStream(filePath);
    doc.pipe(stream);

    const pageWidth = doc.page.width - doc.page.margins.left - doc.page.margins.right;
    const colWidth = pageWidth / columns.length;
    const rowHeight = 22;
    let y = doc.page.margins.top;

    // Title
    doc.fontSize(16).fillColor("#1F3864").font("Helvetica-Bold")
      .text(reportTitle, doc.page.margins.left, y);
    y += 26;
    doc.fontSize(9).fillColor("#888888").font("Helvetica")
      .text(`Generated ${new Date().toLocaleString()}`, doc.page.margins.left, y);
    y += 24;

    function drawHeader() {
      doc.rect(doc.page.margins.left, y, pageWidth, rowHeight).fill("#2E5FAC");
      doc.fillColor("#FFFFFF").font("Helvetica-Bold").fontSize(9);
      columns.forEach((c, i) => {
        doc.text(String(c.label), doc.page.margins.left + i * colWidth + 6, y + 6, {
          width: colWidth - 10, ellipsis: true
        });
      });
      y += rowHeight;
    }

    function newPageIfNeeded() {
      if (y + rowHeight > doc.page.height - doc.page.margins.bottom) {
        doc.addPage();
        y = doc.page.margins.top;
        drawHeader();
      }
    }

    drawHeader();

    doc.font("Helvetica").fontSize(9).fillColor("#1b2740");
    data.forEach((row, rowIndex) => {
      newPageIfNeeded();

      if (rowIndex % 2 === 1) {
        doc.rect(doc.page.margins.left, y, pageWidth, rowHeight).fill("#F6F9FF");
        doc.fillColor("#1b2740");
      }

      columns.forEach((c, i) => {
        const value = row[c.key];
        doc.text(String(value ?? ""), doc.page.margins.left + i * colWidth + 6, y + 6, {
          width: colWidth - 10, ellipsis: true
        });
      });
      y += rowHeight;
    });

    doc.end();
    stream.on("finish", () => resolve(filePath));
    stream.on("error", reject);
  });
}

module.exports = { exportCSV, exportExcel, exportPDF };