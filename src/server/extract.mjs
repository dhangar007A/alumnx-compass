import { extractProfile } from "../domain/profile.mts";
process.once("message", async ({ ext, bytes }) => {
  const buf = Buffer.from(bytes);
  try {
    let text = "";
    if (ext === "pdf" && buf.subarray(0, 5).toString() === "%PDF-") {
      const { getDocument } = await import("pdfjs-dist/legacy/build/pdf.mjs");
      const pdf = await getDocument({
        data: Uint8Array.from(buf),
        isEvalSupported: false,
        verbosity: 0,
      }).promise;
      if (pdf.numPages > 15) throw Error();
      for (let p = 1; p <= pdf.numPages; p++) {
        const page = await pdf.getPage(p);
        text +=
          (await page.getTextContent()).items
            .map((item) => item.str + (item.hasEOL ? "\n" : " "))
            .join("") + "\n";
      }
      await pdf.destroy();
    } else if (ext === "docx" && buf.readUInt32LE(0) === 0x04034b50) {
      const end = buf.lastIndexOf(Buffer.from("504b0506", "hex"));
      if (end < 0) throw Error();
      let offset = buf.readUInt32LE(end + 16),
        size = 0;
      for (let i = 0; i < buf.readUInt16LE(end + 10); i++) {
        if (buf.readUInt32LE(offset) !== 0x02014b50) throw Error();
        size += buf.readUInt32LE(offset + 24);
        if (size > 20_000_000) throw Error();
        offset +=
          46 +
          buf.readUInt16LE(offset + 28) +
          buf.readUInt16LE(offset + 30) +
          buf.readUInt16LE(offset + 32);
      }
      const { default: mammoth } = await import("mammoth");
      text = (await mammoth.extractRawText({ buffer: buf })).value;
    } else if (
      ext === "doc" &&
      buf.subarray(0, 8).toString("hex") === "d0cf11e0a1b11ae1"
    ) {
      const { default: Extractor } = await import("word-extractor");
      text = (await new Extractor().extract(buf)).getBody();
    }
    if (text.trim().length < 15 || text.length > 80000) throw Error();
    process.send(extractProfile(text));
  } catch {
    process.send(null);
  }
});
