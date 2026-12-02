import mongoose from "mongoose";
import { attachDatabasePool } from "@vercel/functions";

// Reuse one connection across requests (serverless instances stay warm between calls).
const cached = globalThis.__mongoose || (globalThis.__mongoose = { promise: null });

const connectDB = async () => {
    if (mongoose.connection.readyState === 1) return mongoose.connection;

    if (!process.env.MONGODB_URI) {
        throw new Error("MONGODB_URI is not set");
    }

    if (!cached.promise) {
        cached.promise = mongoose
            .connect(process.env.MONGODB_URI, {
                serverSelectionTimeoutMS: 10000,
                maxPoolSize: 10,
                // Close idle connections quickly: a connection left open while a serverless instance is
                // suspended gets reset, and the next query fails (PoolClearedError / ECONNRESET)
                maxIdleTimeMS: 5000,
            })
            .then((m) => {
                // On Vercel, let idle connections close before the instance is suspended
                if (process.env.VERCEL) attachDatabasePool(m.connection.getClient());
                console.log(`MongoDB connected: ${m.connection.host}`);
                return m.connection;
            })
            .catch((error) => {
                // Allow the next request to retry instead of crashing the process
                cached.promise = null;
                console.error(`Error connecting to MongoDB: ${error.message}`);
                throw error;
            });
    }

    return cached.promise;
};

export default connectDB;
