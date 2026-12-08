/** Builds clinic-faq.docx (a minimal but valid Word file) for the Day 7 tests. Run once: npx tsx scripts/fixtures/make-docx.mts */
import { writeFileSync } from "node:fs";
import JSZip from "jszip";
const p = (t: string, rtl = false) => `<w:p>${rtl ? "<w:pPr><w:bidi/></w:pPr>" : ""}<w:r>${rtl ? "<w:rPr><w:rtl/></w:rPr>" : ""}<w:t xml:space="preserve">${t}</w:t></w:r></w:p>`;
const zip = new JSZip();
zip.file("[Content_Types].xml", `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>`);
zip.file("_rels/.rels", `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>`);
zip.file("word/document.xml", `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>${[
  p("Frequently asked questions"),
  p("Do you accept Tawuniya insurance? Yes, we accept Tawuniya and Bupa."),
  p("هل تقبلون تأمين التعاونية؟ نعم، نقبل التعاونية وبوبا.", true),
].join("")}</w:body></w:document>`);
writeFileSync(new URL("./clinic-faq.docx", import.meta.url), await zip.generateAsync({ type: "nodebuffer" }));
console.log("written");
