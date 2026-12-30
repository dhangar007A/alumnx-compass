import { yearsWorked } from "../domain/experience.mts";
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
    const skills = [
      "JavaScript",
      "TypeScript",
      "Python",
      "Java",
      "C++",
      "C#",
      "Go",
      "Rust",
      "SQL",
      "HTML",
      "CSS",
      "PHP",
      "Kotlin",
      "React",
      "Vue",
      "Angular",
      "Next.js",
      "Node.js",
      "Express",
      "Fastify",
      "FastAPI",
      "Django",
      "Flask",
      "Spring Boot",
      "REST",
      "GraphQL",
      "PostgreSQL",
      "MySQL",
      "MongoDB",
      "Redis",
      "Git",
      "Docker",
      "Kubernetes",
      "AWS",
      "Azure",
      "GCP",
      "Linux",
      "CI/CD",
      "Excel",
      "Power BI",
      "Tableau",
      "Pandas",
      "NumPy",
      "PyTorch",
      "TensorFlow",
      "Scikit-learn",
      "Machine Learning",
      "Deep Learning",
      "Computer Vision",
      "NLP",
      "LLM",
      "RAG",
      "MCP",
      "Generative AI",
      "LangChain",
      "LangGraph",
      "Gemini",
      "OpenAI",
      "Figma",
      "UX",
      "Tailwind",
      "Data Science",
      "Data Analysis",
      "Spark",
    ];
    const lines = text
      .replace(/\breact(?:[. ]?js)\b/gi, "React")
      .replace(/\bnext[ ]?js\b/gi, "Next.js")
      .replace(/\bnode[ ]?js\b/gi, "Node.js")
      .replace(/\b(?:golang)\b/gi, "Go")
      .replace(/\bK8s\b/gi, "Kubernetes")
      .replace(/\bpostgres\b/gi, "PostgreSQL")
      .replace(/\bLLMs\b/gi, "LLM")
      .replace(/\bretrieval[ -]augmented generation\b/gi, "RAG")
      .replace(/\bmodel context protocol\b/gi, "MCP")
      .replace(
        /\b(?:want to learn|hoping to learn|plan to learn|interested in learning|no (?:prior )?experience (?:in|with)|not familiar with|never used|no knowledge of)\b[^;\n]*?(?=[.!?](?:\s|$)|[;\n]|$)/gi,
        "",
      )
      .split(/\n|[.;]\s+/);
    const found = skills.filter((s) =>
      lines.some((line) =>
        new RegExp(
          "(?:^|[^a-z0-9])" + s.replace(/[+.]/g, "\\$&") + "(?:$|[^a-z0-9])",
          "i",
        ).test(line),
      ),
    );
    const education = text.match(
      /\b(?:B\.?\s?Tech|M\.?\s?Tech|B\.?Sc|M\.?Sc|BCA|MCA|MBA|PhD|Bachelors?|Masters?|B\.E\.)\b/i,
    )?.[0];
    const targetRole = text.match(
      /\b(?:full[ -]?stack|front[ -]?end|back[ -]?end|AI|ML|software|data|cloud|DevOps|machine learning)\s+(engineer|developer|analyst|scientist)\b/i,
    )?.[0];
    process.send({
      skills: found,
      years: yearsWorked(text),
      education,
      targetRole,
    });
  } catch {
    process.send(null);
  }
});
