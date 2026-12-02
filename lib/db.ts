import { MongoClient, type Collection, type Db } from "mongodb";
import type { RoomDocument } from "@/lib/rooms/types";

const uri = process.env.MONGODB_URI;

declare global {
  // eslint-disable-next-line no-var
  var _mongoClientPromise: Promise<MongoClient> | undefined;
}

function getClientPromise(): Promise<MongoClient> {
  if (!uri) {
    return Promise.reject(
      new Error("MONGODB_URI is not set. Add it to .env.local (see .env.example)."),
    );
  }

  if (process.env.NODE_ENV === "development") {
    if (!global._mongoClientPromise) {
      const client = new MongoClient(uri);
      global._mongoClientPromise = client.connect();
    }
    return global._mongoClientPromise;
  }

  const client = new MongoClient(uri);
  return client.connect();
}

export async function getDb(): Promise<Db> {
  const client = await getClientPromise();
  return client.db("pictayo");
}

export async function getRoomsCollection(): Promise<Collection<RoomDocument>> {
  const db = await getDb();
  const col = db.collection<RoomDocument>("rooms");
  await col.createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 }).catch(() => undefined);
  await col.createIndex({ code: 1 }, { unique: true }).catch(() => undefined);
  return col;
}
