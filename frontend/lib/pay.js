const CHECKOUT_SRC = 'https://checkout.razorpay.com/v1/checkout.js'

let loading = null

/** Injects the Razorpay checkout script once, on demand. */
export function loadRazorpayScript() {
  if (typeof window === 'undefined') return Promise.reject(new Error('server side'))
  if (window.Razorpay) return Promise.resolve(window.Razorpay)
  loading ??= new Promise((resolve, reject) => {
    const script = document.createElement('script')
    script.src = CHECKOUT_SRC
    script.onload = () => resolve(window.Razorpay)
    script.onerror = () => {
      loading = null
      reject(new Error('Could not load the payment gateway. Check your network.'))
    }
    document.body.appendChild(script)
  })
  return loading
}

/**
 * Opens the Razorpay widget and resolves with the signed payment details.
 * Throws Error('cancelled') when the customer closes the popup.
 */
export async function openRazorpayCheckout(options) {
  const Razorpay = await loadRazorpayScript()
  if (!Razorpay) throw new Error('Payment gateway unavailable')
  return new Promise((resolve, reject) => {
    const checkout = new Razorpay({
      ...options,
      theme: { color: '#15803d', backdrop: { themeColor: 'transparent' } },
      modal: { ondismiss: () => reject(new Error('cancelled')) },
      handler: (result) => resolve(result),
    })
    checkout.on('payment.failed', (event) => {
      reject(new Error(event?.error?.description || 'Payment failed'))
    })
    checkout.open()
  })
}
