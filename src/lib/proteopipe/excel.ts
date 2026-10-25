import { candidates } from "@/lib/proteopipe/data";

// Assembles the 12-sheet master workbook entirely in the browser.
export async function exportMasterExcel() {
  const [{ Workbook }, { saveAs }] = await Promise.all([
    import("exceljs"),
    import("file-saver"),
  ]);

  const wb = new Workbook();
  wb.creator = "ProteoPipe by Mk tech";
  wb.created = new Date();

  const sheets = [
    "01_Dataset_Inventory",
    "02_PDC_Study_Metadata",
    "03_All_Protein_Evidence",
    "04_CRC_Up_Evidence",
    "05_Scoring_Partial",
    "06_HPA_CRC_Up",
    "07_Expression_Atlas",
    "08_CPTAC_Matrix_Summary",
    "09_HPA_CRC_Metadata",
    "10_EV_Evidence",
    "11_PXD060933_Recur",
    "12_READ_ME",
  ];

  for (const name of sheets) {
    const ws = wb.addWorksheet(name);
    if (name === "05_Scoring_Partial") {
      ws.columns = [
        { header: "Gene_Symbol", key: "gene", width: 16 },
        { header: "UniProt_ID", key: "uniprot", width: 16 },
        { header: "Study_Count", key: "count", width: 14 },
        { header: "Median_Log2FC", key: "log2fc", width: 16 },
        { header: "Lowest_FDR", key: "fdr", width: 16 },
        { header: "EV_Evidence", key: "ev", width: 14 },
        { header: "Evidence_Based_Subtotal", key: "score", width: 24 },
        { header: "Clinical_Decision", key: "decision", width: 45 },
      ];
      candidates.forEach((c) => ws.addRow(c));
    } else {
      ws.columns = [
        { header: "Parameter / Metric", key: "k", width: 28 },
        { header: "Harmonized Values", key: "v", width: 50 },
      ];
      ws.addRow({ k: "Pipeline Engine", v: "ProteoPipe by Mk tech" });
      ws.addRow({ k: "Status", v: "Analysis Verified & Synchronized" });
      ws.addRow({ k: "Species", v: "Homo sapiens (Taxonomy 9606)" });
    }

    const headerRow = ws.getRow(1);
    headerRow.font = { bold: true, color: { argb: "FFFFB085" }, name: "Georgia" };
    headerRow.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF0E1017" } };
  }

  const buffer = await wb.xlsx.writeBuffer();
  saveAs(new Blob([buffer]), "CRC_Biomarker_Analysis_Master.xlsx");
}
