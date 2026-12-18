import api from "../utils/axios"

export async function createPayment(plan, userId, signal) {
    if (typeof window.Razorpay !== "function") throw new Error("Checkout unavailable")
    const { data } = await api.post("/api/payment/create", { plan, userId }, { signal })
    const { order, key_id, plan: selected } = data
    if (!order?.id || !key_id || !selected?.name) throw new Error("Missing order details")
    signal.throwIfAborted()

    // Dismissal and successful checkout can race. Settle the checkout once,
    // with verification handled independently so retries never create an order.
    return new Promise(resolve => {
        const checkout = new window.Razorpay({
            key: key_id,
            amount: order.amount,
            currency: order.currency,
            name: "Vertex AI",
            description: `${selected.name} · ${selected.credits} AI credits`,
            order_id: order.id,
            handler: ({ razorpay_order_id, razorpay_payment_id, razorpay_signature }) => {
                resolve({ razorpay_order_id, razorpay_payment_id, razorpay_signature })
            },
            modal: { ondismiss: () => resolve(null) },
            theme: { color: "#4f46e5" }
        })
        checkout.open()
    })
}

export async function verifyPayment(receipt) {
    const { data } = await api.post("/api/payment/verify", receipt)
    return data.user
}
