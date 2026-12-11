import mongoose from 'mongoose';

let dbConnected = false;
let memoryMode = false;

export function isDbConnected() {
  return dbConnected;
}

export function isMemoryMode() {
  return memoryMode;
}

/**
 * Connect to MongoDB using MONGODB_URI.
 * If ALLOW_IN_MEMORY_FALLBACK=true and MongoDB is unreachable, activates
 * in-memory persistence so local development and automated tests still run cleanly.
 */
export async function connectDatabase({
  uri = process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/live_quiz_game',
  allowFallback = process.env.ALLOW_IN_MEMORY_FALLBACK === 'true',
} = {}) {
  if (/<db_username>|<password>/i.test(uri)) {
    const placeholderErr = new Error(
      'MONGODB_URI contains an unreplaced placeholder (<db_username> or <password>). Replace it with your actual MongoDB credentials in server/.env.'
    );
    if (allowFallback) {
      dbConnected = false;
      memoryMode = true;
      console.warn(`[DB] ${placeholderErr.message} Using IN-MEMORY fallback mode.`);
      return { connected: false, mode: 'memory' };
    }
    throw placeholderErr;
  }

  try {
    await mongoose.connect(uri, {
      serverSelectionTimeoutMS: 2500,
    });
    dbConnected = true;
    memoryMode = false;
    console.log(`[DB] Connected to MongoDB (${mongoose.connection.name})`);
    return { connected: true, mode: 'mongodb' };
  } catch (err) {
    if (allowFallback) {
      dbConnected = false;
      memoryMode = true;
      console.warn(
        `[DB] MongoDB unreachable (${err.message}). Running in IN-MEMORY fallback mode.`
      );
      return { connected: false, mode: 'memory' };
    }
    throw err;
  }
}

export async function disconnectDatabase() {
  if (dbConnected) {
    await mongoose.disconnect();
    dbConnected = false;
  }
}
