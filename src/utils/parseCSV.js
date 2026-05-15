import Papa from "papaparse";

export function parseCSV(buffer) {
  const csv = buffer.toString("utf8");
  const { data } = Papa.parse(csv, { header: true, skipEmptyLines: true });
  return data;
}