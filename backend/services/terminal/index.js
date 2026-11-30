import express from "express"
import dotenv from "dotenv"
import { connectDb } from "./config/db.js"
dotenv.config()
const port=process.env.PORT || 8005

const app=express()
app.use(express.json())



app.get("/",(req,res)=>{
    res.json({"message":"hello from terminal service"});
})

app.listen(port,()=>{
    connectDb()
    console.log(`terminal service started at ${port}`)
})