/** Small hand-built PDFs for the rendering spec. No third-party book content. */

/** 64×64, left half red (200, 30, 30), right half white. */
const JPEG2000_IMAGE =
  "AAAADGpQICANCocKAAAAFGZ0eXBqcDIgAAAAAGpwMiAAAAAtanAyaAAAABZpaGRyAAAAQAAAAEAAAwcHAAAAAAAPY29scgEAAAAAABAAAAGNanAyY/9P/1EALwAAAAAAQAAAAEAAAAAAAAAAAAAAAEAAAABAAAAAAAAAAAAAAwcBAQcBAQcBAf9SAAwAAAABAAUEBAAB/1wAE0BASEhQSEhQSEhQSEhQSEhQ/2QAJQABQ3JlYXRlZCBieSBPcGVuSlBFRyB2ZXJzaW9uIDIuNS40/5AACgAAAAABBgAB/5PPtBQM1gTDv9+AMAlAjjKQP9+AMAlAjjKQP8HzhQAIHh7pf8faCgAIHh7tecfaCgAIHh7tecHzhgAXKuEzxpvH2hIAFyrhMQhE4QZ/x9oSABcq4TEIROEGf8HziwAhbfGOv3WzBxRhIMfaIgAhbfGOv3WzBxRhIPnwhKaD38faIgAhbfGOv3WzBxRhIPnwhKaD38HzjwA18j+pyVYqUjnst/wFgPvH2hoANfI/qq63GAM0AAAMI8faGgA18j+qrrcYAzQAAAwjwfOLAF76xT+a+MuAGEhLx9oaAF76xT+b9BvgDCQl/3/H2hoAXvrFP5v0G+AMJCX/f//Z";
/** 64×64, left half black, right half white: page information plus one MMR generic region. */
const JBIG2_IMAGE =
  "AAAAADAAAQAAABMAAABAAAAAQAAAAAAAAAAAAAAAAAAAASYAAQAAADAAAABAAAAAQAAAAAAAAAAAAAEmoNX///////////////////////////////gAgAg=";

export type SamplePage = {
  width?: number;
  height?: number;
  rotate?: number;
  /** Drawing commands; `/F1` is Helvetica (not embedded), `/F2` Japanese (not embedded). */
  content?: string;
  image?: "jpeg2000" | "jbig2";
  /** Not a page at all. Use it last: pdf.js stops counting pages at the first bad one. */
  broken?: boolean;
};

export function samplePdf(pages: ReadonlyArray<SamplePage>): Buffer {
  const objects: Array<Buffer<ArrayBuffer>> = [];
  const add = (body: string | Buffer<ArrayBuffer>) => {
    objects.push(Buffer.isBuffer(body) ? body : Buffer.from(body, "latin1"));
    return objects.length;
  };
  const stream = (dict: string, bytes: Buffer<ArrayBuffer>) =>
    add(
      Buffer.concat([
        Buffer.from(`<< ${dict} /Length ${bytes.length} >>\nstream\n`),
        bytes,
        Buffer.from("\nendstream"),
      ]),
    );

  add("<< /Type /Catalog /Pages 2 0 R >>");
  add(""); // the page tree, filled in below
  const helvetica = add("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>");
  const descriptor = add(
    "<< /Type /FontDescriptor /FontName /HeiseiMin-W3 /Flags 6 /FontBBox [-123 -257 1001 910] /ItalicAngle 0 /Ascent 709 /Descent -241 /CapHeight 709 /StemV 69 >>",
  );
  const cid = add(
    `<< /Type /Font /Subtype /CIDFontType0 /BaseFont /HeiseiMin-W3 /CIDSystemInfo << /Registry (Adobe) /Ordering (Japan1) /Supplement 2 >> /DW 1000 /FontDescriptor ${descriptor} 0 R >>`,
  );
  const japanese = add(
    `<< /Type /Font /Subtype /Type0 /BaseFont /HeiseiMin-W3-90ms-RKSJ-H /Encoding /90ms-RKSJ-H /DescendantFonts [${cid} 0 R] >>`,
  );
  const imageDict = "/Type /XObject /Subtype /Image /Width 64 /Height 64";
  const jpeg2000 = stream(`${imageDict} /Filter /JPXDecode`, Buffer.from(JPEG2000_IMAGE, "base64"));
  const jbig2 = stream(
    `${imageDict} /ColorSpace /DeviceGray /BitsPerComponent 1 /Filter /JBIG2Decode`,
    Buffer.from(JBIG2_IMAGE, "base64"),
  );

  const kids = pages.map((page) => {
    const { width = 612, height = 792, rotate = 0, content = "", image, broken } = page;
    if (broken) {
      return add("(not a page)");
    }
    const paint = image ? `q ${width} 0 0 ${height} 0 0 cm /Im1 Do Q` : content;
    const contents = stream("", Buffer.from(paint, "latin1"));
    return add(
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${width} ${height}] /Rotate ${rotate} /Resources << /Font << /F1 ${helvetica} 0 R /F2 ${japanese} 0 R >> /XObject << /Im1 ${image === "jbig2" ? jbig2 : jpeg2000} 0 R >> >> /Contents ${contents} 0 R >>`,
    );
  });
  objects[1] = Buffer.from(
    `<< /Type /Pages /Kids [${kids.map((n) => `${n} 0 R`).join(" ")}] /Count ${kids.length} >>`,
  );

  const parts = [Buffer.from("%PDF-1.7\n")];
  const offsets: Array<number> = [];
  let length = parts[0]?.length ?? 0;
  const push = (part: Buffer<ArrayBuffer>) => {
    parts.push(part);
    length += part.length;
  };
  for (const [index, body] of objects.entries()) {
    offsets.push(length);
    push(Buffer.concat([Buffer.from(`${index + 1} 0 obj\n`), body, Buffer.from("\nendobj\n")]));
  }
  const xref = length;
  push(
    Buffer.from(
      `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n${offsets
        .map((n) => `${String(n).padStart(10, "0")} 00000 n \n`)
        .join(
          "",
        )}trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`,
    ),
  );
  return Buffer.concat(parts);
}

/** `count` text pages, with other sizes for the pages listed in `odd`. */
export function textPages(
  count: number,
  odd: Readonly<Record<number, { width: number; height: number }>> = {},
): Array<SamplePage> {
  return Array.from({ length: count }, (_, i) => {
    const size = odd[i + 1] ?? { width: 612, height: 792 };
    return {
      ...size,
      content: `BT /F1 24 Tf 60 ${size.height - 100} Td (Page number ${i + 1} of the garden book) Tj ET`,
    };
  });
}
