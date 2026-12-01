import fs from "node:fs/promises";
import path from "node:path";
import { createHash } from "node:crypto";
import { deflateRawSync, inflateRawSync } from "node:zlib";

export const sha256 = (bytes) => createHash("sha256").update(bytes).digest("hex");
export function workspaceRoot(args = process.argv.slice(2)) {
  const index = args.indexOf("--root");
  if (index >= 0 && !args[index + 1]) throw new Error("--root needs a directory");
  return path.resolve(index >= 0 ? args[index + 1] : ".");
}
export function inside(root, relative) {
  if (!relative || path.isAbsolute(relative) || relative.split(/[\\/]/).includes("..")) throw new Error(`Unsafe relative path: ${relative}`);
  const result = path.resolve(root, relative), prefix = path.resolve(root) + path.sep;
  if (result !== path.resolve(root) && !result.startsWith(prefix)) throw new Error(`Path escapes intended directory: ${relative}`);
  return result;
}
export async function filesUnder(root, prefix = "") {
  const output = [];
  for (const entry of await fs.readdir(inside(root, prefix || "."), { withFileTypes: true })) {
    const relative = path.posix.join(prefix, entry.name);
    if (entry.isSymbolicLink()) throw new Error(`Symbolic link not allowed in asset pack: ${relative}`);
    if (entry.isDirectory()) output.push(...await filesUnder(root, relative)); else if (entry.isFile()) output.push(relative);
  }
  return output.sort();
}
const crcTable = Uint32Array.from({ length: 256 }, (_, i) => {
  let value = i; for (let bit = 0; bit < 8; bit++) value = value & 1 ? 0xedb88320 ^ value >>> 1 : value >>> 1;
  return value >>> 0;
});
export function crc32(bytes) {
  let value = 0xffffffff;
  for (const byte of bytes) value = crcTable[(value ^ byte) & 255] ^ value >>> 8;
  return (value ^ 0xffffffff) >>> 0;
}
/** Small deterministic standard ZIP writer; no external archiver or credentials. */
export async function writeZip(folder, destination) {
  const local = [], central = []; let offset = 0;
  const files = await filesUnder(folder);
  for (const relative of files) {
    const bytes = await fs.readFile(inside(folder, relative));
    const name = Buffer.from(`${path.basename(folder)}/${relative}`), compressed = deflateRawSync(bytes, { level: 6 });
    const payload = compressed.length < bytes.length ? compressed : bytes, method = payload === compressed ? 8 : 0;
    const crc = crc32(bytes), header = Buffer.alloc(30);
    header.writeUInt32LE(0x04034b50); header.writeUInt16LE(20, 4); header.writeUInt16LE(0x800, 6); header.writeUInt16LE(method, 8); header.writeUInt16LE(33, 12);
    header.writeUInt32LE(crc, 14); header.writeUInt32LE(payload.length, 18); header.writeUInt32LE(bytes.length, 22); header.writeUInt16LE(name.length, 26);
    local.push(header, name, payload);
    const record = Buffer.alloc(46); record.writeUInt32LE(0x02014b50); record.writeUInt16LE(20, 4); record.writeUInt16LE(20, 6); record.writeUInt16LE(0x800, 8); record.writeUInt16LE(method, 10); record.writeUInt16LE(33, 14);
    record.writeUInt32LE(crc, 16); record.writeUInt32LE(payload.length, 20); record.writeUInt32LE(bytes.length, 24); record.writeUInt16LE(name.length, 28); record.writeUInt32LE(offset, 42);
    central.push(record, name); offset += header.length + name.length + payload.length;
  }
  const directory = Buffer.concat(central), end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50); end.writeUInt16LE(files.length, 8); end.writeUInt16LE(files.length, 10); end.writeUInt32LE(directory.length, 12); end.writeUInt32LE(offset, 16);
  await fs.writeFile(destination, Buffer.concat([...local, directory, end]));
}
export async function readZip(file) {
  const zip = await fs.readFile(file), end = zip.lastIndexOf(Buffer.from([0x50, 0x4b, 0x05, 0x06]));
  if (end < 0) throw new Error("ZIP directory is missing");
  const count = zip.readUInt16LE(end + 10), entries = new Map(); let cursor = zip.readUInt32LE(end + 16);
  for (let i = 0; i < count; i++) {
    if (zip.readUInt32LE(cursor) !== 0x02014b50) throw new Error("Invalid ZIP directory");
    const method = zip.readUInt16LE(cursor + 10), crc = zip.readUInt32LE(cursor + 16), size = zip.readUInt32LE(cursor + 20), unpacked = zip.readUInt32LE(cursor + 24);
    const nameLength = zip.readUInt16LE(cursor + 28), extra = zip.readUInt16LE(cursor + 30), comment = zip.readUInt16LE(cursor + 32), local = zip.readUInt32LE(cursor + 42);
    const name = zip.toString("utf8", cursor + 46, cursor + 46 + nameLength);
    if (name.startsWith("/") || name.includes("\\") || name.split("/").includes("..") || entries.has(name)) throw new Error(`Unsafe or duplicate ZIP entry: ${name}`);
    if (unpacked > 100 * 1024 * 1024 || zip.readUInt32LE(local) !== 0x04034b50) throw new Error(`Invalid ZIP entry: ${name}`);
    const start = local + 30 + zip.readUInt16LE(local + 26) + zip.readUInt16LE(local + 28), compressed = zip.subarray(start, start + size);
    const bytes = method === 0 ? compressed : method === 8 ? inflateRawSync(compressed, { maxOutputLength: unpacked }) : null;
    if (!bytes || bytes.length !== unpacked || crc32(bytes) !== crc) throw new Error(`ZIP checksum mismatch: ${name}`);
    entries.set(name, bytes); cursor += 46 + nameLength + extra + comment;
  }
  return entries;
}
