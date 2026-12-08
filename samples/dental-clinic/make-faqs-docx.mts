/**
 * Builds smile-care-faqs.docx from faqs.md (English + Arabic FAQ pairs).
 * The "Questions to try on the agent" part is left out on purpose: it is for
 * testing, not knowledge the agent should learn.
 * Run from the repo root: npx tsx samples/dental-clinic/make-faqs-docx.mts
 */
import { readFileSync, writeFileSync } from "node:fs";
import JSZip from "jszip";

const md = readFileSync(new URL("./faqs.md", import.meta.url), "utf8").replace(/\r\n/g, "\n");
const body = md.split("\n---\n")[0]; // drop the testing section

type Block = { kind: "h2" | "q" | "a"; text: string; rtl: boolean };
const blocks: Block[] = [];
let rtl = false;
const lines = body.split("\n");
for (let i = 0; i < lines.length; i++) {
  const line = lines[i].trim();
  if (line.startsWith("## ")) {
    rtl = /[؀-ۿ]/.test(line);
    blocks.push({ kind: "h2", text: rtl ? "الأسئلة الشائعة" : "Frequently asked questions", rtl });
  } else if (/^\*\*\d+\. .+\*\*$/.test(line)) {
    blocks.push({ kind: "q", text: line.replace(/^\*\*\d+\. /, "").replace(/\*\*$/, ""), rtl });
    const answer = lines[i + 1]?.trim();
    if (answer) blocks.push({ kind: "a", text: answer, rtl }), i++;
  }
}

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
function para(text: string, opts: { rtl: boolean; style?: string; bold?: boolean; size?: number; color?: string; after?: number; pageBreak?: boolean }) {
  const pPr = [
    opts.style ? `<w:pStyle w:val="${opts.style}"/>` : "",
    opts.pageBreak ? "<w:pageBreakBefore/>" : "",
    opts.rtl ? "<w:bidi/>" : "",
    `<w:spacing w:after="${opts.after ?? 120}"/>`,
  ].join("");
  const rPr = [
    `<w:rFonts w:ascii="Segoe UI" w:hAnsi="Segoe UI" w:cs="Segoe UI"/>`,
    opts.bold ? "<w:b/><w:bCs/>" : "",
    opts.color ? `<w:color w:val="${opts.color}"/>` : "",
    opts.size ? `<w:sz w:val="${opts.size}"/><w:szCs w:val="${opts.size}"/>` : "",
    opts.rtl ? "<w:rtl/>" : "",
  ].join("");
  return `<w:p><w:pPr>${pPr}</w:pPr><w:r><w:rPr>${rPr}</w:rPr><w:t xml:space="preserve">${esc(text)}</w:t></w:r></w:p>`;
}

let sectionCount = 0;
let n = 0;
const paras: string[] = [
  para("Smile Care Dental Clinic", { rtl: false, style: "Title", bold: true, size: 40, color: "05735F", after: 60 }),
  para("Frequently asked questions · الأسئلة الشائعة", { rtl: false, size: 24, color: "4D5A56", after: 240 }),
];
for (const b of blocks) {
  if (b.kind === "h2") {
    n = 0;
    paras.push(para(b.text, { rtl: b.rtl, style: "Heading1", bold: true, size: 30, color: "05735F", after: 160, pageBreak: sectionCount++ > 0 }));
  } else if (b.kind === "q") {
    n++;
    paras.push(para(`${n}. ${b.text}`, { rtl: b.rtl, style: "Heading2", bold: true, size: 23, after: 60 }));
  } else {
    paras.push(para(b.text, { rtl: b.rtl, size: 22, after: 220 }));
  }
}

const W = `xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"`;
const zip = new JSZip();
zip.file("[Content_Types].xml", `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/><Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/></Types>`);
zip.file("_rels/.rels", `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>`);
zip.file("word/_rels/document.xml.rels", `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`);
zip.file("word/styles.xml", `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:styles ${W}>
<w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="Segoe UI" w:hAnsi="Segoe UI" w:cs="Segoe UI"/><w:sz w:val="22"/><w:szCs w:val="22"/><w:lang w:val="en-GB" w:bidi="ar-SA"/></w:rPr></w:rPrDefault><w:pPrDefault><w:pPr><w:spacing w:line="276" w:lineRule="auto"/></w:pPr></w:pPrDefault></w:docDefaults>
<w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/></w:style>
<w:style w:type="paragraph" w:styleId="Title"><w:name w:val="Title"/><w:basedOn w:val="Normal"/></w:style>
<w:style w:type="paragraph" w:styleId="Heading1"><w:name w:val="heading 1"/><w:basedOn w:val="Normal"/><w:pPr><w:keepNext/><w:outlineLvl w:val="0"/></w:pPr></w:style>
<w:style w:type="paragraph" w:styleId="Heading2"><w:name w:val="heading 2"/><w:basedOn w:val="Normal"/><w:pPr><w:keepNext/><w:outlineLvl w:val="1"/></w:pPr></w:style>
</w:styles>`);
zip.file("word/document.xml", `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document ${W}><w:body>${paras.join("")}<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1134" w:right="1134" w:bottom="1134" w:left="1134" w:header="708" w:footer="708" w:gutter="0"/></w:sectPr></w:body></w:document>`);
writeFileSync(new URL("./smile-care-faqs.docx", import.meta.url), await zip.generateAsync({ type: "nodebuffer" }));
console.log(`written: ${blocks.filter((b) => b.kind === "q").length} questions`);
