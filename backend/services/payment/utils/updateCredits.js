import axios from "axios"
export const addCredits=async ({userId,credits,plan}) => {
    try {  
        const {data}=await axios.post(`${process.env.AUTH_SERVICE}/user/add-credits`,{userId,credits,plan})
        return data
    } catch (error) {
        console.log(error)
        return null
    }
}
