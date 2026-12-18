import { ArrowLeft, Check, Crown, Sparkles, Zap } from 'lucide-react';
import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom';
import { motion } from "motion/react"
import { createPayment, verifyPayment } from '../features/payment';
import { useDispatch, useSelector, useStore } from 'react-redux';
import { setUserdata } from '../redux/userSlice';
const plans = [
    {
        key: "free",
        name: "Free",
        description: "For trying out the VertexAI IDE.",
        price: "₹0",
        period: "at signup",
        credits: "100 AI credits",
        icon: Zap,
        features: [
            "100 AI credits",
            "AI code generation",
            "Project editor",
            "HTML / CSS / JS preview",
            "Basic project management",
        ],
    },
    {
        key: "pro",
        name: "Pro",
        description: "For developers who build regularly.",
        price: "₹299",
        period: "one time",
        credits: "500 AI credits",
        icon: Sparkles,
        popular: true,
        features: [
            "500 AI credits",
            "50 AI requests at 10 credits each",
            "Project editor and preview",
            "Credits added to your current balance",
        ],
        button: "Upgrade to Pro",
    },
    {
        key: "team",
        name: "Team",
        description: "For larger projects and frequent AI use.",
        price: "₹799",
        period: "one time",
        credits: "2,000 AI credits",
        icon: Crown,
        features: [
            "2,000 AI credits",
            "200 AI requests at 10 credits each",
            "Project editor and preview",
            "Credits added to your current balance",
        ],
        button: "Upgrade to Team",
    },
];


function Plan() {
    const navigate = useNavigate()
    const dispatch = useDispatch()
    const store = useStore()
    const { userData } = useSelector((state) => state.user)
    const [payingFor, setPayingFor] = useState(null)
    const [notice, setNotice] = useState(null)
    const inProgress = useRef(null)
    const receipt = useRef(null)
    const currentPlan = userData?.plan || "free"
    const userId = userData?._id

    useEffect(() => () => inProgress.current?.abort(), [])

    const handlePayment = async (plan) => {
        if (!userId || inProgress.current || !plan) return
        const controller = new AbortController()
        inProgress.current = controller
        setPayingFor(plan)
        setNotice(null)
        try {
            // Keep the signed checkout response in memory only until verified.
            receipt.current ??= await createPayment(plan, userId, controller.signal)
            if (!receipt.current || store.getState().user.userData?._id !== userId) return
            const user = await verifyPayment(receipt.current)
            if (user?._id !== userId) throw new Error("Payment account mismatch")
            if (store.getState().user.userData?._id !== userId) return
            receipt.current = null
            dispatch(setUserdata(user))
            setNotice({ text: `Payment verified. Your balance is ${user.credits} AI credits.` })
        } catch (error) {
            if (receipt.current) {
                setNotice({
                    error: true,
                    retry: plan,
                    text: "Payment verification is pending. Retry here without paying again."
                })
            } else if (!controller.signal.aborted) {
                const text = error.response?.status === 409
                    ? "Your account changed. Refresh before checking out."
                    : "Could not open checkout. Check your connection and try again."
                setNotice({ error: true, text })
            }
        } finally {
            inProgress.current = null
            setPayingFor(null)
        }
    }
    return (
        <div className='min-h-screen bg-slate-50 px-5 py-8 text-slate-900 dark:bg-[#07070c] dark:text-white'>
            <div className='pointer-events-none fixed left-1/2 top-0 h-[500px] w-[700px] -translate-x-1/2 rounded-full bg-indigo-500/[0.08] blur-[140px]' />

            <div className='relative mx-auto max-w-6xl'>
                <div className='mb-12 flex items-center justify-between'>
                    <button
                        onClick={() => navigate("/")}
                        className='
              flex
              items-center
              gap-2
              rounded-lg
              border
              border-slate-200
              bg-white
              px-3
              py-2
              text-sm
              font-medium
              text-slate-600
              transition
              hover:bg-slate-50
              dark:border-white/[0.08]
              dark:bg-white/[0.03]
              dark:text-slate-300
              dark:hover:bg-white/[0.06]
            
'>
                        <ArrowLeft size={16} />
                        Back
                    </button>
                    <div className='text-sm font-semibold'>
                        Vertex AI
                    </div>

                </div>

                <div className='mx-auto mb-12 max-w-2xl text-center'>
                    <div className="
              mx-auto
              mb-4
              flex
              w-fit
              items-center
              gap-2
              rounded-full
              border
              border-indigo-500/20
              bg-indigo-500/10
              px-3
              py-1.5
              text-xs
              font-medium
              text-indigo-600
              dark:text-indigo-300
            "
                    >
                        <Sparkles size={13} />
                        Simple pricing for developers
                    </div>

                    <h1 className="text-4xl font-bold tracking-tight sm:text-5xl">
                        Build more.
                        <span className="text-indigo-500">
                            {" "}Ship faster.
                        </span>
                    </h1>

                    <p className="mt-4 text-sm leading-6 text-slate-500 dark:text-slate-400">
                        Your balance is {userData?.credits ?? 0} AI credits. Each AI request costs 10 credits.
                    </p>
                    {notice && (
                        <div role={notice.error ? "alert" : "status"}
                            className={`mt-4 text-sm ${notice.error ? "text-amber-700 dark:text-amber-300" : "text-emerald-700 dark:text-emerald-300"}`}>
                            {notice.text}
                            {notice.retry && (
                                <button className="ml-2 font-semibold underline"
                                    onClick={() => handlePayment(notice.retry)}>
                                    Retry verification
                                </button>
                            )}
                        </div>
                    )}
                </div>
                <div className='grid gap-5 md:grid-cols-3'>
                    {plans.map((plan, index) => {
                        const Icon = plan.icon
                        const isCurrentPlan = plan.key === currentPlan
                        const included = plan.key === "free" || (currentPlan === "team" && plan.key === "pro")
                        const disabled = included || !userId || Boolean(payingFor || notice?.retry)
                        let label = isCurrentPlan ? `Buy ${plan.credits}` : plan.button
                        if (included) label = isCurrentPlan ? "Current Plan" : "Included"
                        if (payingFor === plan.key) label = "Processing..."
                        return (
                            <motion.div
                                key={plan.name}
                                initial={{
                                    opacity: 0,
                                    y: 20,
                                }}
                                animate={{
                                    opacity: 1,
                                    y: 0,
                                }}
                                transition={{
                                    delay: index * 0.08,
                                }}
                                whileHover={{
                                    y: -4,
                                }}
                                className={`
                  relative
                  flex
                  flex-col
                  rounded-2xl
                  border
                  p-6
                  transition
                  ${plan.popular
                                        ? `
                        border-indigo-500/40
                        bg-white
                        shadow-xl
                        shadow-indigo-500/10
                        dark:bg-white/[0.05]
                      `
                                        : `
                        border-slate-200
                        bg-white/70
                        dark:border-white/[0.08]
                        dark:bg-white/[0.025]
                      `
                                    }
                `}

                            >

                                {plan.popular && (
                                    <div className=' absolute
                      -top-3
                      left-1/2
                      -translate-x-1/2
                      rounded-full
                      bg-indigo-600
                      px-3
                      py-1
                      text-[10px]
                      font-bold
                      uppercase
                      tracking-wider
                      text-white
'>
                                        Most Popular
                                    </div>
                                )}

                                <div className="
                    mb-5
                    flex
                    h-10
                    w-10
                    items-center
                    justify-center
                    rounded-xl
                    bg-slate-900/5
                    text-slate-700
                    dark:bg-white/10
                    dark:text-white
                  "
                                >
                                    <Icon size={16} />
                                </div>
                                <h1 className='text-lg font-bold'>{plan.name}</h1>
                                <p className='mt-1 min-h-[40px] text-xs leading-5 text-slate-500 dark:text-slate-400'>{plan.description}</p>
                                <div className='mt-5 flex items-end gap-1'>
                                    <span className='text-3xl font-bold tracking-tight'>{plan.price}</span>
                                    <span className='mb-1 text-xs text-slate-400'>{plan.period}</span>
                                </div>
                                <div className="
                    mt-4
                    flex
                    items-center
                    gap-2
                    rounded-lg
                    border
                    border-slate-200
                    bg-slate-50
                    px-3
                    py-2.5
                    text-xs
                    font-semibold
                    text-slate-700
                    dark:border-white/[0.07]
                    dark:bg-white/[0.04]
                    dark:text-slate-200
                  "
                                >     <Zap size={14}
                                    className="text-indigo-500"
                                    fill="currentColor"
                                    />          {plan.credits}

                                </div>

                                <button
                                    onClick={() => handlePayment(plan.key)}
                                    disabled={disabled}
                                    className={`
                    mt-5
                    w-full
                    rounded-lg
                    py-2.5
                    text-xs
                    font-semibold
                    transition
                    ${disabled
                                            ? `
                          cursor-default
                          bg-slate-100
                          text-slate-400
                          dark:bg-white/[0.06]
                          dark:text-slate-500
                        `
                                            : plan.popular
                                                ? `
                          bg-indigo-600
                          text-white
                          shadow-lg
                          shadow-indigo-500/20
                          hover:bg-indigo-500
                        `
                                                : `
                          bg-slate-900
                          text-white
                          hover:opacity-90
                          dark:bg-white
                          dark:text-slate-900
                        `
                                        }
                  `}>   {label}

                                </button>

                                <div className='mt-6 border-t border-slate-200 pt-5 dark:border-white/[0.07]'>
                                    <p className='mb-3 text-[11px] font-semibold uppercase tracking-wider text-slate-400'>Includes</p>
                                    <ul className='space-y-3'>
                                        {plan.features.map((feature) => (
                                            <li
                                                key={feature}
                                                className="
                            flex
                            items-start
                            gap-2.5
                            text-xs
                            text-slate-600
                            dark:text-slate-300
                          "
                                            >
                                                <Check size={14}
                                                    className="
                              mt-0.5
                              shrink-0
                              text-emerald-500
                            "
                                                />
                                                <span>
                                                    {feature}
                                                </span>

                                            </li>
                                        ))}
                                    </ul>
                                </div>
                            </motion.div>
                        )
                    })}
                </div>

                <div className='mt-10 text-center text-[11px] text-slate-400 dark:text-slate-600'>
                    Each purchase adds credits once. There is no automatic renewal or monthly reset.
                </div>

            </div>
        </div>
    )
}

export default Plan
