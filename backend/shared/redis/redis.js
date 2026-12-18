import Redis from "ioredis"

const redis=new Redis(process.env.REDIS_URL || "redis://127.0.0.1:6379", {
    lazyConnect: true,
    maxRetriesPerRequest: 2,
    connectTimeout: 5000
})

redis.on("error", error => console.error("Redis connection failed", error.code))

redis.on("connect",()=>{
    console.log("redis connected")
})

export default redis;
