import mongoose from "mongoose";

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
            })
            .then((m) => {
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
