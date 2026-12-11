import { AsyncLocalStorage } from 'node:async_hooks';
import { mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { GridFSBucket, MongoClient, ObjectId } from 'mongodb';

export const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
export const UPLOAD_DIR = process.env.UPLOAD_DIR || join(ROOT, 'uploads');
export const UPLOAD_STORAGE = process.env.UPLOAD_STORAGE || 'local';
export const DB_NAME = process.env.MONGODB_DB || 'barangay_reservation';

if (!['local', 'atlas'].includes(UPLOAD_STORAGE)) {
  throw new Error('UPLOAD_STORAGE must be either "local" or "atlas".');
}

mkdirSync(UPLOAD_DIR, { recursive: true });

const transactions = new AsyncLocalStorage();
let client;
let database;
let proofBucket;

const options = () => {
  const session = transactions.getStore();
  return session ? { session } : {};
};

export async function connectDatabase() {
  if (database) return database;
  if (!process.env.MONGODB_URI) {
    throw new Error('MONGODB_URI is required. Add your Atlas connection string to the local .env file.');
  }
  client = new MongoClient(process.env.MONGODB_URI, { serverSelectionTimeoutMS: 15000 });
  try {
    await client.connect();
    database = client.db(DB_NAME);
    proofBucket = new GridFSBucket(database, { bucketName: 'residency_proofs' });
    await Promise.all([
      database.collection('users').createIndex({ user_id: 1 }, { unique: true }),
      database.collection('users').createIndex({ email_normalized: 1 }, { unique: true }),
      database.collection('facilities').createIndex({ facility_id: 1 }, { unique: true }),
      database.collection('facilities').createIndex({ facility_name: 1 }, { unique: true }),
      database.collection('equipment').createIndex({ equipment_id: 1 }, { unique: true }),
      database.collection('equipment').createIndex({ item_name: 1 }, { unique: true }),
      database.collection('reservations').createIndex({ reservation_id: 1 }, { unique: true }),
      database.collection('reservations').createIndex({ user_id: 1 }),
      database.collection('reservations').createIndex({ facility_id: 1, reservation_date: 1, status: 1, start_time: 1 }),
      database.collection('reservation_equipment').createIndex({ res_equip_id: 1 }, { unique: true }),
      database.collection('reservation_equipment').createIndex({ reservation_id: 1, equipment_id: 1 }, { unique: true }),
      database.collection('reservation_equipment').createIndex({ equipment_id: 1 }),
      database.collection('payments').createIndex({ payment_id: 1 }, { unique: true }),
      database.collection('payments').createIndex({ reservation_id: 1 }, { unique: true }),
      database.collection('payments').createIndex({ or_number: 1 }, { unique: true, partialFilterExpression: { or_number: { $type: 'string' } } }),
      database.collection('inspections').createIndex({ inspection_id: 1 }, { unique: true }),
      database.collection('inspections').createIndex({ reservation_id: 1 }, { unique: true }),
    ]);
    return database;
  } catch (error) {
    await client.close();
    client = undefined;
    database = undefined;
    proofBucket = undefined;
    throw error;
  }
}

export function collection(name) {
  if (!database) throw new Error('MongoDB is not connected. Call connectDatabase() before using the database.');
  return database.collection(name);
}

export const publicDocument = ({ _id, schedule_version, inventory_version, reservation_version, ...fields }) => fields;
export const findOne = (name, filter = {}) => collection(name).findOne(filter, options());
export async function findMany(name, filter = {}, { sort, limit } = {}) {
  let cursor = collection(name).find(filter, options());
  if (sort) cursor = cursor.sort(sort);
  if (limit) cursor = cursor.limit(limit);
  return cursor.toArray();
}
export const countDocuments = (name, filter = {}) => collection(name).countDocuments(filter, options());

export async function nextId(name) {
  const counters = collection('counters');
  await counters.updateOne({ _id: name }, { $inc: { sequence: 1 } }, { ...options(), upsert: true });
  return (await counters.findOne({ _id: name }, options())).sequence;
}

export async function insertDocument(name, idField, fields) {
  const id = fields[idField] ?? await nextId(name);
  const document = { ...fields, [idField]: Number(id), _id: Number(id) };
  await collection(name).insertOne(document, options());
  return document;
}

export const insertManyDocuments = (name, documents) =>
  collection(name).insertMany(documents, options());
export const setSequence = (name, sequence) =>
  collection('counters').updateOne({ _id: name }, { $set: { sequence } }, { ...options(), upsert: true });

export const updateOne = (name, filter, update) =>
  collection(name).updateOne(filter, update, options());
export const updateMany = (name, filter, update) =>
  collection(name).updateMany(filter, update, options());
export const deleteOne = (name, filter) => collection(name).deleteOne(filter, options());
export const deleteMany = (name, filter) => collection(name).deleteMany(filter, options());

export function storeProof(bytes, filename, contentType) {
  if (!proofBucket) throw new Error('MongoDB is not connected. Call connectDatabase() before storing files.');
  const stream = proofBucket.openUploadStream(filename, { metadata: { contentType } });
  return new Promise((resolve, reject) => {
    stream.once('error', reject);
    stream.once('finish', () => resolve(stream.id.toString()));
    stream.end(bytes);
  });
}

export async function readProof(id) {
  if (!proofBucket) throw new Error('MongoDB is not connected. Call connectDatabase() before reading files.');
  if (!ObjectId.isValid(id)) return null;
  const objectId = new ObjectId(id);
  const file = await collection('residency_proofs.files').findOne({ _id: objectId });
  if (!file) return null;
  const chunks = [];
  for await (const chunk of proofBucket.openDownloadStream(objectId)) chunks.push(chunk);
  return { bytes: Buffer.concat(chunks), contentType: file.metadata?.contentType };
}

export async function deleteProof(id) {
  if (!proofBucket) throw new Error('MongoDB is not connected. Call connectDatabase() before deleting files.');
  if (!ObjectId.isValid(id)) return;
  const objectId = new ObjectId(id);
  if (await collection('residency_proofs.files').findOne({ _id: objectId })) {
    await proofBucket.delete(objectId);
  }
}

export async function withTransaction(fn) {
  if (!client) throw new Error('MongoDB is not connected. Call connectDatabase() before using the database.');
  if (transactions.getStore()) return fn();
  const session = client.startSession();
  let result;
  try {
    await session.withTransaction(async () => {
      result = await transactions.run(session, fn);
    });
    return result;
  } finally {
    await session.endSession();
  }
}

export async function lockSchedule(facilityId) {
  const result = await updateOne('facilities', { facility_id: facilityId }, { $inc: { schedule_version: 1 } });
  if (!result.matchedCount) throw new Error('Facility not found while locking its schedule.');
}

export async function lockUser(userId) {
  const result = await updateOne('users', { user_id: userId }, { $inc: { reservation_version: 1 } });
  if (!result.matchedCount) throw Object.assign(new Error('Please log in again.'), { status: 401 });
}

export async function lockEquipment(equipmentIds) {
  for (const id of [...new Set(equipmentIds)].sort((a, b) => a - b)) {
    await updateOne('equipment', { equipment_id: id }, { $inc: { inventory_version: 1 } });
  }
}

export async function closeDatabase() {
  if (client) await client.close();
  client = undefined;
  database = undefined;
  proofBucket = undefined;
}
