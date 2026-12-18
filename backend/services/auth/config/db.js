import mongoose from "mongoose"

export const connectDb=async () => {
    try {
        await mongoose.connect(process.env.MONGODB_URI);
        console.log("db connected")
    } catch (error) {
       throw new Error(`Database connection failed (${error.name}). Check MONGODB_URI and network access.`)
    }
}
