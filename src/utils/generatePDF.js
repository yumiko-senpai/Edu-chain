import PDFDocument from "pdfkit";

export function generatePDF(student) {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument();
    const chunks = [];

    doc.on("data", chunk => chunks.push(chunk));
    doc.on("end", () => resolve(Buffer.concat(chunks)));
    doc.on("error", reject);

    // simple layout for now
    doc.fontSize(20).text("Student Report", { align: "center" });
    doc.moveDown();
    doc.fontSize(14).text(`Name: ${student.name}`);
    doc.text(`Math: ${student.math}`);
    doc.text(`English: ${student.english}`);
    doc.text(`Science: ${student.science}`);
    doc.text(`Grade: ${student.grade}`);

    doc.end();
  });
}