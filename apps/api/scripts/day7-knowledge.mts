/**
 * Day 7 "done when" test: an uploaded file shows in the Documents list with
 * its extracted text. Plus manual FAQs.
 *
 * Run with the API running (npm run dev):   npm run test:day7
 *
 * Covers: PDF (English + Arabic page, page numbers kept), DOCX with an Arabic
 * file name, an old Windows-Arabic TXT, a PDF with no text, the list (no text
 * inside), the detail (text per page), download of the original, duplicates,
 * fake/broken/too-big files, roles, tenant isolation, CSRF, FAQ CRUD and
 * validation, and delete (also from Cloudinary).
 * Deletes everything it created at the end (including Cloudinary files).
 */
import { readFileSync } from "node:fs";
import { ObjectId } from "mongodb";
import type { KnowledgeDocument } from "@wakeel/shared";
import { collections } from "../src/db/collections.js";
import { deleteFile, isStorageConfigured, signedDownloadUrl } from "../src/services/cloudinary.js";

const API = (process.env.TEST_API_URL ?? "http://localhost:4000").replace(/\/$/, "");
const ORIGIN = "http://localhost:3000";
const run = Date.now().toString(36);
const created = { businessIds: [] as string[], emails: [] as string[] };
const fixture = (name: string) => readFileSync(new URL(`./fixtures/${name}`, import.meta.url));

class Browser {
  cookie = "";
  async call(method: string, path: string, body?: unknown, headers: Record<string, string> = {}) {
    const isForm = body instanceof FormData; // multipart: fetch sets the content-type + boundary itself
    const res = await fetch(API + path, {
      method,
      headers: { ...(isForm || body === undefined ? {} : { "content-type": "application/json" }), origin: ORIGIN, ...(this.cookie ? { cookie: this.cookie } : {}), ...headers },
      body: body === undefined ? undefined : isForm ? body : JSON.stringify(body),
    });
    const setCookie = res.headers.get("set-cookie");
    if (setCookie) this.cookie = setCookie.split(";")[0];
    const buf = Buffer.from(await res.arrayBuffer());
    let json: any = null;
    try {
      json = buf.length ? JSON.parse(buf.toString("utf8")) : null;
    } catch {
      json = null;
    }
    return { status: res.status, json, buf, headers: res.headers };
  }
  upload(bytes: Uint8Array, name: string, type = "application/octet-stream", headers: Record<string, string> = {}) {
    const form = new FormData();
    form.append("file", new Blob([new Uint8Array(bytes)], { type }), name);
    return this.call("POST", "/api/knowledge/documents", form, headers);
  }
}

let passed = 0;
let failed = 0;
function expect(name: string, ok: boolean, info?: unknown) {
  if (ok) passed++;
  else failed++;
  console.log(`${ok ? "✅" : "❌"} ${name}${ok || info === undefined ? "" : `\n     got: ${JSON.stringify(info).slice(0, 400)}`}`);
}
const email = (who: string) => {
  const e = `${who}.${run}@wakeel.test`;
  created.emails.push(e);
  return e;
};

async function main() {
  console.log(`Testing ${API} (Cloudinary ${isStorageConfigured() ? "configured" : "NOT configured: files won't be stored"})\n`);
  const PASS = "correct-horse-1";
  const ownerA = new Browser();
  const regA = await ownerA.call("POST", "/api/auth/register", { businessName: "Al Noor Dental", name: "Sara A", email: email("owner-a"), password: PASS });
  created.businessIds.push(regA.json?.business?.id);
  const ownerB = new Browser();
  const regB = await ownerB.call("POST", "/api/auth/register", { businessName: "Riyadh Auto Parts", name: "Omar B", email: email("owner-b"), password: PASS });
  created.businessIds.push(regB.json?.business?.id);
  const reviewerEmail = email("rev-a");
  await ownerA.call("POST", "/api/team", { name: "Ali Reviewer", email: reviewerEmail, role: "reviewer", password: PASS });
  const reviewer = new Browser();
  await reviewer.call("POST", "/api/auth/login", { email: reviewerEmail, password: PASS });

  // ── 1. Empty to start ──────────────────────────────────────
  const empty = await ownerA.call("GET", "/api/knowledge/documents");
  expect("New business: no documents, limits sent", empty.status === 200 && empty.json?.documents?.length === 0 && empty.json?.limits?.maxBytes === 4 * 1024 * 1024, empty.json);

  // ── 2. PDF with an English and an Arabic page ──────────────
  const pdfBytes = fixture("clinic-guide.pdf");
  const pdf = await ownerA.upload(pdfBytes, "clinic-guide.pdf", "application/pdf");
  const pd = pdf.json?.document;
  expect("Upload PDF → 201", pdf.status === 201, pdf.json);
  expect("PDF: kind pdf, 2 pages, status ready", pd?.kind === "pdf" && pd?.pageCount === 2 && pd?.status === "ready", pd && { kind: pd.kind, pages: pd.pageCount, status: pd.status });
  expect("PDF page 1 = English text", pd?.pages?.[0]?.page === 1 && pd.pages[0].text.includes("Teeth cleaning costs 300 SAR"), pd?.pages?.[0]);
  expect("PDF page 2 = Arabic in READING order (not reversed)", pd?.pages?.[1]?.text.includes("تنظيف الأسنان يكلف 300 ريال ويستغرق حوالي 45 دقيقة"), pd?.pages?.[1]?.text);
  expect("Arabic letters normalised (no presentation forms)", !/[ﹰ-﻿]/.test(pd?.pages?.[1]?.text ?? "x"));
  expect("Arabic wrapped line with marks reads correctly", pd?.pages?.[1]?.text.includes("من الساعة العاشرة صباحا حتى الرابعة عصرا"), pd?.pages?.[1]?.text);
  expect("Uploader name recorded", pd?.uploadedBy === "Sara A", pd?.uploadedBy);
  if (isStorageConfigured()) expect("Original file stored in Cloudinary", pd?.stored === true);

  // ── 3. DOCX with an Arabic file name ───────────────────────
  const docx = await ownerA.upload(fixture("clinic-faq.docx"), "أسئلة شائعة.docx");
  const dd = docx.json?.document;
  expect("Upload DOCX → 201", docx.status === 201, docx.json);
  expect("Arabic file name kept (UTF-8, not mojibake)", dd?.name === "أسئلة شائعة.docx", dd?.name);
  expect("DOCX text: English and Arabic", dd?.kind === "docx" && dd.pages[0].text.includes("Tawuniya") && dd.pages[0].text.includes("نقبل التعاونية وبوبا"), dd?.pages);

  // ── 4. TXT saved by old Windows software (Arabic code page 1256) ──
  const cp1256 = Buffer.from([0xe3, 0xd1, 0xcd, 0xc8, 0xc7, 0x20, 0x62, 0x6f, 0x6f, 0x6b]); // "مرحبا book"
  const txt = await ownerA.upload(cp1256, "notes.txt", "text/plain");
  expect("TXT in Windows-1256 → Arabic decoded", txt.status === 201 && txt.json?.document?.pages?.[0]?.text === "مرحبا book", txt.json?.document?.pages);

  // ── 5. A PDF with no selectable text (like a scan) ─────────
  const scan = await ownerA.upload(fixture("scanned.pdf"), "scan.pdf", "application/pdf");
  expect("Scanned PDF → saved with status no_text", scan.status === 201 && scan.json?.document?.status === "no_text" && scan.json.document.charCount === 0, scan.json?.document);

  // ── 6. The list (the "done when") ──────────────────────────
  const list = await ownerA.call("GET", "/api/knowledge/documents");
  const docs: KnowledgeDocument[] = list.json?.documents ?? [];
  expect("List shows all 4 uploads, newest first", docs.length === 4 && docs[0].name === "scan.pdf" && docs[3].name === "clinic-guide.pdf", docs.map((d) => d.name));
  expect("List has NO text inside (stays small)", docs.every((d) => !("pages" in d)));
  const detail = await ownerA.call("GET", `/api/knowledge/documents/${pd?.id}`);
  expect("Detail reloads the extracted text, page by page", detail.status === 200 && detail.json?.document?.pages?.length === 2 && detail.json.document.pages[1].text === pd?.pages?.[1]?.text);

  // ── 7. Download the original ───────────────────────────────
  if (isStorageConfigured()) {
    const dl = await ownerA.call("GET", `/api/knowledge/documents/${dd?.id}/file`);
    expect("Download returns the exact original bytes", dl.status === 200 && dl.buf.equals(fixture("clinic-faq.docx")), dl.status);
    expect("Download keeps the Arabic file name (filename*)", (dl.headers.get("content-disposition") ?? "").includes(`filename*=UTF-8''${encodeURIComponent("أسئلة شائعة.docx")}`), dl.headers.get("content-disposition"));
  }

  // ── 8. Bad uploads ─────────────────────────────────────────
  const dup = await ownerA.upload(pdfBytes, "same-file-new-name.pdf", "application/pdf");
  expect("Same file again (new name) → 409 duplicate_document", dup.status === 409 && dup.json?.error?.code === "duplicate_document" && dup.json.error.details?.name === "clinic-guide.pdf", dup.json);
  const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==", "base64");
  const fake = await ownerA.upload(png, "price-list.pdf", "application/pdf");
  expect("An image renamed to .pdf → 415 unsupported_file", fake.status === 415 && fake.json?.error?.code === "unsupported_file", fake.json);
  const exe = await ownerA.upload(Buffer.from("MZ\x90\x00binary\x00\x00"), "readme.txt", "text/plain");
  expect("Binary file named .txt → 415", exe.status === 415, exe.json);
  const broken = await ownerA.upload(Buffer.from("%PDF-1.7\nthis is not really a pdf"), "broken.pdf", "application/pdf");
  expect("Broken PDF → 422 unreadable_file (nothing stored)", broken.status === 422 && broken.json?.error?.code === "unreadable_file", broken.json);
  const big = await ownerA.upload(Buffer.alloc(4 * 1024 * 1024 + 10, 0x61), "big.txt", "text/plain");
  expect("Over 4 MB → 413 payload_too_large", big.status === 413 && big.json?.error?.code === "payload_too_large", big.json);
  const none = await ownerA.call("POST", "/api/knowledge/documents", new FormData());
  expect("No file → 400 no_file", none.status === 400 && none.json?.error?.code === "no_file", none.json);
  const after = await ownerA.call("GET", "/api/knowledge/documents");
  expect("Failed uploads saved nothing", after.json?.documents?.length === 4, after.json?.documents?.length);

  // ── 9. Roles, isolation, CSRF, login ───────────────────────
  const revList = await reviewer.call("GET", "/api/knowledge/documents");
  const revRead = await reviewer.call("GET", `/api/knowledge/documents/${pd?.id}`);
  expect("Reviewer can list and read", revList.json?.documents?.length === 4 && revRead.status === 200);
  const revUp = await reviewer.upload(Buffer.from("hello"), "r.txt", "text/plain");
  const revDel = await reviewer.call("DELETE", `/api/knowledge/documents/${pd?.id}`);
  expect("Reviewer cannot upload or delete → 403", revUp.status === 403 && revDel.status === 403, [revUp.status, revDel.status]);
  const bList = await ownerB.call("GET", "/api/knowledge/documents");
  expect("Business B sees none of A's documents", bList.json?.documents?.length === 0, bList.json?.documents);
  const bRead = await ownerB.call("GET", `/api/knowledge/documents/${pd?.id}`);
  const bFile = await ownerB.call("GET", `/api/knowledge/documents/${pd?.id}/file`);
  const bDel = await ownerB.call("DELETE", `/api/knowledge/documents/${pd?.id}`);
  expect("B reading/downloading/deleting A's document → 404", bRead.status === 404 && bFile.status === 404 && bDel.status === 404, [bRead.status, bFile.status, bDel.status]);
  const bSame = await ownerB.upload(pdfBytes, "clinic-guide.pdf", "application/pdf");
  expect("B may upload the same file (duplicates are per business)", bSame.status === 201, bSame.json);
  const csrf = await ownerA.upload(Buffer.from("hi there"), "x.txt", "text/plain", { origin: "https://evil.example" });
  expect("Upload from another website → 403 bad_origin", csrf.status === 403 && csrf.json?.error?.code === "bad_origin", csrf.json);
  const anon = await new Browser().call("GET", "/api/knowledge/documents");
  expect("Not logged in → 401", anon.status === 401);

  // ── 10. FAQs ───────────────────────────────────────────────
  const faq = await ownerA.call("POST", "/api/knowledge/faqs", { question: "  هل تقبلون تأمين التعاونية؟ ", answer: "نعم، نقبل التعاونية وبوبا." });
  expect("Add an Arabic FAQ → 201 (trimmed)", faq.status === 201 && faq.json?.faq?.question === "هل تقبلون تأمين التعاونية؟", faq.json);
  const faq2 = await ownerA.call("POST", "/api/knowledge/faqs", { question: "Is parking free?", answer: "Yes, in the basement." });
  const badFaq = await ownerA.call("POST", "/api/knowledge/faqs", { question: "Hi", answer: "" });
  const rules = Object.fromEntries((badFaq.json?.error?.details ?? []).map((d: any) => [d.field, d.rule]));
  expect("Invalid FAQ → 400 with field rules", badFaq.status === 400 && rules.question === "too_small" && rules.answer === "required", badFaq.json?.error?.details);
  const faqs = await ownerA.call("GET", "/api/knowledge/faqs");
  expect("FAQ list newest first", faqs.json?.faqs?.length === 2 && faqs.json.faqs[0].question === "Is parking free?", faqs.json?.faqs);
  const edit = await ownerA.call("PUT", `/api/knowledge/faqs/${faq2.json?.faq?.id}`, { question: "Is parking free?", answer: "Yes, free for 2 hours in the basement." });
  expect("Edit FAQ → saved", edit.status === 200 && edit.json?.faq?.answer.includes("2 hours") && edit.json.faq.updatedAt >= edit.json.faq.createdAt, edit.json);
  const bEdit = await ownerB.call("PUT", `/api/knowledge/faqs/${faq2.json?.faq?.id}`, { question: "Hacked?", answer: "Yes" });
  const bFaqs = await ownerB.call("GET", "/api/knowledge/faqs");
  expect("B can't edit A's FAQ (404) or see it", bEdit.status === 404 && bFaqs.json?.faqs?.length === 0, [bEdit.status, bFaqs.json?.faqs?.length]);
  const revFaq = await reviewer.call("POST", "/api/knowledge/faqs", { question: "Reviewer question", answer: "No" });
  expect("Reviewer can't add an FAQ → 403", revFaq.status === 403);
  const delFaq = await ownerA.call("DELETE", `/api/knowledge/faqs/${faq.json?.faq?.id}`);
  const delAgain = await ownerA.call("DELETE", `/api/knowledge/faqs/${faq.json?.faq?.id}`);
  expect("Delete FAQ → 204, then 404", delFaq.status === 204 && delAgain.status === 404, [delFaq.status, delAgain.status]);
  const badId = await ownerA.call("GET", "/api/knowledge/documents/not-an-id");
  expect("Malformed id → 404 (not a crash)", badId.status === 404);

  // ── 11. Delete a document (and its stored file) ────────────
  const { documents } = await collections();
  const stored = await documents.findOne({ _id: new ObjectId(pd?.id) });
  const del = await ownerA.call("DELETE", `/api/knowledge/documents/${pd?.id}`);
  const gone = await ownerA.call("GET", `/api/knowledge/documents/${pd?.id}`);
  expect("Delete document → 204, then 404", del.status === 204 && gone.status === 404, [del.status, gone.status]);
  if (stored?.file) {
    const cdn = await fetch(signedDownloadUrl(stored.file.publicId, "raw"));
    expect("Its file is gone from Cloudinary too", cdn.status === 404, cdn.status);
  }
  const reupload = await ownerA.upload(pdfBytes, "clinic-guide.pdf", "application/pdf");
  expect("After delete, the same file can be uploaded again", reupload.status === 201, reupload.json?.error);
}

async function cleanup() {
  const ids = created.businessIds.filter(Boolean).map((id) => new ObjectId(id));
  const { businesses, users, sessions, documents, faqs, chunks } = await collections();
  let files = 0;
  for (const d of await documents.find({ businessId: { $in: ids }, file: { $exists: true } }, { projection: { file: 1 } }).toArray()) {
    await deleteFile(d.file!.publicId, "raw").catch(() => {});
    files++;
  }
  const docs = await documents.deleteMany({ businessId: { $in: ids } });
  await faqs.deleteMany({ businessId: { $in: ids } });
  await chunks.deleteMany({ businessId: { $in: ids } }); // Day 8: uploads now also make chunks
  await sessions.deleteMany({ businessId: { $in: ids } });
  const u = await users.deleteMany({ $or: [{ businessId: { $in: ids } }, { email: { $in: created.emails } }] });
  const b = await businesses.deleteMany({ _id: { $in: ids } });
  console.log(`\nCleaned up: ${b.deletedCount} businesses, ${u.deletedCount} users, ${docs.deletedCount} documents, ${files} stored files.`);
}

try {
  await main();
} catch (err) {
  failed++;
  console.error("💥", err);
} finally {
  await cleanup().catch((e) => console.error("cleanup failed:", e.message));
  console.log(`\n${passed} passed, ${failed} failed`);
  process.exit(failed ? 1 : 0);
}
