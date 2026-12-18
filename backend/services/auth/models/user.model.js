import mongoose from "mongoose";

const userSchema = new mongoose.Schema({
    firebaseUid: {
      type: String,
      required: true,
      unique: true,
      trim: true,
    },
    name: {
      type: String,
      required: true,
      trim: true,
    },
    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true
    },
    avatar: {
      type: String,
      default: "",
    },
    credits:{
        type:Number,
        default:100,
        min:0
    },
    creditedOrderIds: { type: [String], select: false },
    aiCharges: { type: [String], select: false },
    plan: {
        type: String,
        enum: ["free", "pro", "team"],
        default: "free"
    }
},{
    timestamps: true
})

const User=mongoose.model("User",userSchema)
export default User;
