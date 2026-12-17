const services = [
  { name: "Photo Prints", detail: "Glossy & matte finishes", price: 49, image: "https://images.unsplash.com/photo-1516035069371-29a1b244cc32?w=700&h=900&fit=crop" },
  { name: "Canvas Prints", detail: "Gallery-wrapped canvas", price: 799, image: "https://images.unsplash.com/photo-1541961017774-22349e4a1262?w=700&h=900&fit=crop" },
  { name: "Photo Frames", detail: "Modern wooden frames", price: 499, image: "https://images.unsplash.com/photo-1513519245088-0e12902e5a38?w=700&h=900&fit=crop" },
  { name: "Personalized Gifts", detail: "Mugs, cushions & more", price: 299, image: "https://images.unsplash.com/photo-1514228742587-6b1558fcca3d?w=700&h=900&fit=crop" }
];

const cart = JSON.parse(localStorage.getItem("printShopCart") || "[]");
const apiUrl = window.PRINT_SHOP_API_URL || "";
let activeCoupon = null;
const $ = (selector) => document.querySelector(selector);
const $$ = (selector) => [...document.querySelectorAll(selector)];

function formatPrice(amount) {
  return `₹${amount.toLocaleString("en-IN")}`;
}

function renderServices() {
  $("#serviceGrid").innerHTML = services.map((service, index) => `
    <article class="service-card">
      <img src="${service.image}" alt="${service.name}">
      <div class="service-info">
        <h3>${service.name}</h3>
        <p>${service.detail} · From ${formatPrice(service.price)}</p>
        <button data-service="${index}" aria-label="Add ${service.name}">→</button>
      </div>
    </article>
  `).join("");
}

function cartTotal() {
  return cart.reduce((sum, item) => sum + item.price * item.quantity, 0);
}

function discountedTotal() {
  const subtotal = cartTotal();
  if (!activeCoupon) return subtotal;
  if (activeCoupon.type === "percent") return Math.max(0, Math.round(subtotal * (1 - activeCoupon.value / 100)));
  return Math.max(0, subtotal - activeCoupon.value);
}

function saveAndRenderCart() {
  localStorage.setItem("printShopCart", JSON.stringify(cart));
  $("#cartCount").textContent = cart.reduce((sum, item) => sum + item.quantity, 0);
  $("#cartSubtotal").textContent = formatPrice(cartTotal());
  const discount = cartTotal() - discountedTotal();
  $("#discountLine").hidden = discount <= 0;
  $("#cartDiscount").textContent = `-${formatPrice(discount)}`;
  $("#cartTotal").textContent = formatPrice(discountedTotal());
  $("#checkoutTotal").textContent = formatPrice(discountedTotal());

  $("#cartItems").innerHTML = cart.length ? cart.map((item, index) => `
    <div class="cart-item">
      <img src="${item.image}" alt="">
      <div><h4>${item.name}</h4><p>${item.detail || ""}</p><p>${formatPrice(item.price)} × ${item.quantity}</p></div>
      <button class="remove-item" data-remove="${index}" aria-label="Remove">×</button>
    </div>
  `).join("") : `<div class="cart-empty"><div><strong>Your bag is empty</strong><br><small>Add something special to get started.</small></div></div>`;
}

function addToCart(item) {
  const existing = cart.find((cartItem) => cartItem.name === item.name && cartItem.detail === item.detail);
  if (existing) existing.quantity += 1;
  else cart.push({ ...item, quantity: 1 });
  saveAndRenderCart();
  showToast(`${item.name} added to your bag`);
  openCart();
}

function openCart() {
  $("#cartDrawer").classList.add("open");
  $("#overlay").classList.add("show");
}

function closePanels() {
  $("#cartDrawer").classList.remove("open");
  $("#overlay").classList.remove("show");
  $$(".modal.open").forEach((modal) => modal.classList.remove("open"));
}

function showToast(message) {
  const toast = $("#toast");
  toast.textContent = message;
  toast.classList.add("show");
  clearTimeout(showToast.timer);
  showToast.timer = setTimeout(() => toast.classList.remove("show"), 2600);
}

renderServices();
saveAndRenderCart();

$("#serviceGrid").addEventListener("click", (event) => {
  const button = event.target.closest("[data-service]");
  if (!button) return;
  const service = services[Number(button.dataset.service)];
  addToCart({ name: service.name, detail: service.detail, price: service.price, image: service.image });
});

$("#cartBtn").addEventListener("click", openCart);
$("#overlay").addEventListener("click", closePanels);
$$("[data-close]").forEach((button) => button.addEventListener("click", closePanels));

$("#cartItems").addEventListener("click", (event) => {
  const button = event.target.closest("[data-remove]");
  if (!button) return;
  cart.splice(Number(button.dataset.remove), 1);
  saveAndRenderCart();
});

$("#menuBtn").addEventListener("click", () => $("#nav").classList.toggle("open"));
$$(".nav a").forEach((link) => link.addEventListener("click", () => $("#nav").classList.remove("open")));

$("#photoUpload").addEventListener("change", (event) => {
  const file = event.target.files[0];
  if (!file) return;
  if (file.size > 20 * 1024 * 1024) {
    showToast("Please select a file smaller than 20 MB");
    event.target.value = "";
    return;
  }
  const reader = new FileReader();
  reader.onload = () => {
    $("#previewImage").src = reader.result;
    showToast("Photo uploaded successfully");
  };
  reader.readAsDataURL(file);
});

$$(".tool").forEach((tool) => tool.addEventListener("click", () => {
  $$(".tool").forEach((item) => item.classList.remove("active"));
  tool.classList.add("active");
  $("#photoFrame").className = `photo-frame ${tool.dataset.size}`;
}));

$$(".size-option").forEach((option) => option.addEventListener("click", () => {
  $$(".size-option").forEach((item) => item.classList.remove("active"));
  option.classList.add("active");
  $("#customPrice").textContent = formatPrice(Number(option.dataset.price));
}));

$$(".finish-option").forEach((option) => option.addEventListener("click", () => {
  $$(".finish-option").forEach((item) => item.classList.remove("active"));
  option.classList.add("active");
}));

$("#addCustomBtn").addEventListener("click", () => {
  const size = $(".size-option.active").dataset.size;
  const finish = $(".finish-option.active").dataset.finish;
  const price = Number($(".size-option.active").dataset.price);
  addToCart({
    name: "Custom Photo Print",
    detail: `${size}" · ${finish}`,
    price,
    image: $("#previewImage").src
  });
});

$("#bookingForm").addEventListener("submit", (event) => {
  event.preventDefault();
  const data = Object.fromEntries(new FormData(event.target));
  const bookings = JSON.parse(localStorage.getItem("printShopBookings") || "[]");
  bookings.unshift({ ...data, id: `BK-${Date.now().toString().slice(-6)}`, createdAt: new Date().toISOString() });
  localStorage.setItem("printShopBookings", JSON.stringify(bookings));
  submitBooking(data).catch(() => {});
  showToast("Appointment request sent successfully");
  event.target.reset();
});

$("#checkoutBtn").addEventListener("click", () => {
  if (!cart.length) return showToast("Your bag is empty");
  closePanels();
  $("#checkoutModal").classList.add("open");
});

$("#checkoutForm").addEventListener("submit", async (event) => {
  event.preventDefault();
  const customer = Object.fromEntries(new FormData(event.target));
  const total = discountedTotal();

  if (!apiUrl || apiUrl.includes("your-backend.example.com")) {
    completeDemoOrder(customer, total);
    showToast("Demo checkout — backend is not connected yet");
    return;
  }

  try {
    const response = await fetch(`${apiUrl}/api/payments/create-order`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ amount: total, customer, items: [...cart] })
    });
    if (!response.ok) throw new Error(await response.text());
    const order = await response.json();
    const options = {
      key: order.keyId,
      amount: order.amount,
      currency: order.currency,
      name: "Print Shop",
      description: "Photo prints and personalized products",
      order_id: order.id,
      prefill: { name: customer.name, email: customer.email, contact: customer.phone },
      theme: { color: "#ef5da8" },
      handler: (payment) => verifyPayment(order.id, payment, customer, total)
    };
    new Razorpay(options).on("payment.failed", () => showToast("Payment failed. Please try again."));
    new Razorpay(options).open();
  } catch (error) {
    console.error(error);
    showToast("Could not start secure payment");
  }
});

async function verifyPayment(orderId, payment, customer, total) {
  try {
    const response = await fetch(`${apiUrl}/api/payments/verify`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ orderId, ...payment, customer, items: [...cart], total })
    });
    if (!response.ok) throw new Error(await response.text());
    completeOrder(customer, total);
  } catch (error) {
    console.error(error);
    showToast("Payment verification failed");
  }
}

async function submitBooking(booking) {
  if (!apiUrl || apiUrl.includes("your-backend.example.com")) return;
  await fetch(`${apiUrl}/api/bookings`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(booking)
  });
}

function completeDemoOrder(customer, total) {
  completeOrder(customer, total);
  showToast("Demo order placed — add your Razorpay key for live payments");
}

function completeOrder(customer, total) {
  const order = {
    id: `PS-${Date.now().toString().slice(-7)}`,
    customer,
    items: [...cart],
    total,
    status: "Confirmed",
    createdAt: new Date().toISOString()
  };
  const orders = JSON.parse(localStorage.getItem("printShopOrders") || "[]");
  orders.unshift(order);
  localStorage.setItem("printShopOrders", JSON.stringify(orders));
  cart.splice(0, cart.length);
  saveAndRenderCart();
  closePanels();
  showToast(`Order ${order.id} placed successfully`);
}

$("#adminBtn").addEventListener("click", () => {
  const orders = JSON.parse(localStorage.getItem("printShopOrders") || "[]");
  const bookings = JSON.parse(localStorage.getItem("printShopBookings") || "[]");
  const revenue = orders.reduce((sum, order) => sum + Number(order.total || 0), 0);
  $("#adminStats").innerHTML = `
    <div class="stat-card"><strong>${orders.length}</strong><span>TOTAL ORDERS</span></div>
    <div class="stat-card"><strong>${formatPrice(revenue)}</strong><span>TOTAL REVENUE</span></div>
    <div class="stat-card"><strong>${bookings.length}</strong><span>BOOKINGS</span></div>
  `;
  renderAdminTab("orders");
  $("#adminModal").classList.add("open");
});

function renderAdminTab(tab) {
  const orders = JSON.parse(localStorage.getItem("printShopOrders") || "[]");
  const bookings = JSON.parse(localStorage.getItem("printShopBookings") || "[]");
  let rows = "";

  if (tab === "orders") {
    rows = orders.length ? orders.map((order) => `
      <div class="order-row">
        <strong>${order.id}</strong>
        <span>${order.customer.name} · ${order.customer.phone}</span>
        <span>${formatPrice(order.total)} · ${order.status}</span>
      </div>
    `).join("") : `<div class="order-row"><span>No orders yet</span><span></span><span></span></div>`;
  } else if (tab === "bookings") {
    rows = bookings.length ? bookings.map((booking) => `
      <div class="order-row">
        <strong>${booking.id}</strong>
        <span>${booking.name} · ${booking.phone}</span>
        <span>${booking.session} · ${booking.date}</span>
      </div>
    `).join("") : `<div class="order-row"><span>No bookings yet</span><span></span><span></span></div>`;
  } else {
    const customers = new Map();
    orders.forEach((order) => customers.set(order.customer.phone, order.customer));
    rows = customers.size ? [...customers.values()].map((customer) => `
      <div class="order-row">
        <strong>${customer.name}</strong>
        <span>${customer.phone}</span>
        <span>${customer.email}</span>
      </div>
    `).join("") : `<div class="order-row"><span>No customers yet</span><span></span><span></span></div>`;
  }
  $("#adminOrders").innerHTML = rows;
}

$$(".admin-tab").forEach((tab) => tab.addEventListener("click", () => {
  $$(".admin-tab").forEach((item) => item.classList.remove("active"));
  tab.classList.add("active");
  renderAdminTab(tab.dataset.adminTab);
}));

$("#applyCoupon").addEventListener("click", () => {
  const code = $("#couponCode").value.trim().toUpperCase();
  const coupons = {
    WELCOME10: { type: "percent", value: 10 },
    PRINT100: { type: "fixed", value: 100 }
  };
  if (!coupons[code]) {
    activeCoupon = null;
    saveAndRenderCart();
    return showToast("Invalid coupon code");
  }
  activeCoupon = coupons[code];
  saveAndRenderCart();
  showToast(`${code} coupon applied`);
});

$("#trackingBtn").addEventListener("click", () => $("#trackingModal").classList.add("open"));

$("#trackingForm").addEventListener("submit", (event) => {
  event.preventDefault();
  const orderId = new FormData(event.target).get("orderId").trim().toUpperCase();
  const orders = JSON.parse(localStorage.getItem("printShopOrders") || "[]");
  const order = orders.find((item) => item.id.toUpperCase() === orderId);
  if (!order) {
    $("#trackingResult").innerHTML = `<p>No order found. Check the order ID and try again.</p>`;
    return;
  }
  $("#trackingResult").innerHTML = `
    <div><strong>${order.id}</strong> · ${order.status}</div>
    <div class="tracking-steps">
      <div class="tracking-step done">Confirmed</div>
      <div class="tracking-step done">Printing</div>
      <div class="tracking-step">Dispatched</div>
      <div class="tracking-step">Delivered</div>
    </div>
  `;
});

$("#whatsappBtn").addEventListener("click", (event) => {
  event.preventDefault();
  const message = encodeURIComponent("Hi Print Shop! I would like to know more about your printing and studio services.");
  window.open(`https://wa.me/919876543210?text=${message}`, "_blank", "noopener");
});

$("#prevService").addEventListener("click", () => $("#serviceGrid").scrollBy({ left: -300, behavior: "smooth" }));
$("#nextService").addEventListener("click", () => $("#serviceGrid").scrollBy({ left: 300, behavior: "smooth" }));

const today = new Date();
$("#bookingForm input[name='date']").min = today.toISOString().split("T")[0];
