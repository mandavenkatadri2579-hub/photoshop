import "dotenv/config";
import crypto from "node:crypto";
import express from "express";
import cors from "cors";
import Razorpay from "razorpay";
import { Resend } from "resend";
import twilio from "twilio";

const app = express();
app.use(cors({ origin: process.env.FRONTEND_URL || "*" }));
app.use("/api/payments/webhook", express.raw({ type: "application/json" }));
app.use(express.json({ limit: "1mb" }));

const razorpay = process.env.RAZORPAY_KEY_ID && process.env.RAZORPAY_KEY_SECRET
  ? new Razorpay({ key_id: process.env.RAZORPAY_KEY_ID, key_secret: process.env.RAZORPAY_KEY_SECRET })
  : null;
const resend = process.env.RESEND_API_KEY ? new Resend(process.env.RESEND_API_KEY) : null;
const twilioClient = process.env.TWILIO_ACCOUNT_SID && process.env.TWILIO_AUTH_TOKEN
  ? twilio(process.env.TWILIO_ACCOUNT_SID, process.env.TWILIO_AUTH_TOKEN)
  : null;

const orders = [];
const bookings = [];

async function notifyOwner(subject, text) {
  const ownerPhone = process.env.OWNER_PHONE;
  const ownerEmail = process.env.OWNER_EMAIL;

  if (resend && ownerEmail) {
    await resend.emails.send({
      from: "Print Shop <orders@updates.printshop.local>",
      to: ownerEmail,
      subject,
      text
    }).catch((error) => console.error("Email notification failed:", error.message));
  }

  if (twilioClient && ownerPhone) {
    const tasks = [];
    if (process.env.TWILIO_PHONE_NUMBER) {
      tasks.push(twilioClient.messages.create({
        from: process.env.TWILIO_PHONE_NUMBER,
        to: ownerPhone,
        body: text
      }));
    }
    if (process.env.TWILIO_WHATSAPP_FROM) {
      tasks.push(twilioClient.messages.create({
        from: process.env.TWILIO_WHATSAPP_FROM,
        to: `whatsapp:${ownerPhone.replace("whatsapp:", "")}`,
        body: text
      }));
    }
    await Promise.allSettled(tasks);
  }
}

function requireAdmin(req, res, next) {
  if (!process.env.ADMIN_PASSWORD) return res.status(500).json({ error: "ADMIN_PASSWORD is not configured" });
  if (req.header("authorization") !== `Bearer ${process.env.ADMIN_PASSWORD}`) {
    return res.status(401).json({ error: "Unauthorized" });
  }
  next();
}

app.get("/api/health", (_req, res) => res.json({ status: "ok" }));

app.post("/api/payments/create-order", async (req, res, next) => {
  try {
    if (!razorpay) return res.status(503).json({ error: "Razorpay is not configured" });
    const amount = Number(req.body.amount);
    if (!Number.isFinite(amount) || amount < 1) return res.status(400).json({ error: "Invalid amount" });
    const order = await razorpay.orders.create({
      amount: Math.round(amount * 100),
      currency: "INR",
      receipt: `PS-${Date.now()}`
    });
    res.json({ id: order.id, amount: order.amount, currency: order.currency, keyId: process.env.RAZORPAY_KEY_ID });
  } catch (error) {
    next(error);
  }
});

app.post("/api/payments/verify", async (req, res) => {
  if (!process.env.RAZORPAY_KEY_SECRET) return res.status(503).json({ error: "Razorpay is not configured" });
  const expected = crypto.createHmac("sha256", process.env.RAZORPAY_KEY_SECRET)
    .update(`${req.body.orderId}|${req.body.razorpay_payment_id}`)
    .digest("hex");
  if (expected !== req.body.razorpay_signature) return res.status(400).json({ error: "Signature mismatch" });

  const order = {
    id: `PS-${Date.now().toString().slice(-7)}`,
    razorpayOrderId: req.body.orderId,
    razorpayPaymentId: req.body.razorpay_payment_id,
    customer: req.body.customer,
    items: req.body.items,
    total: req.body.total,
    status: "Paid",
    createdAt: new Date().toISOString()
  };
  orders.unshift(order);
  await notifyOwner(
    `New paid order ${order.id}`,
    `New paid order ${order.id} for INR ${order.total}. Customer: ${order.customer.name}, ${order.customer.phone}`
  );
  res.json({ status: "verified", order });
});

app.post("/api/payments/webhook", async (req, res) => {
  if (!process.env.RAZORPAY_WEBHOOK_SECRET) return res.status(503).end();
  const signature = req.header("x-razorpay-signature");
  const expected = crypto.createHmac("sha256", process.env.RAZORPAY_WEBHOOK_SECRET).update(req.body).digest("hex");
  if (signature !== expected) return res.status(400).end();
  res.json({ status: "ok" });
});

app.post("/api/bookings", async (req, res) => {
  const booking = { id: `BK-${Date.now().toString().slice(-6)}`, ...req.body, createdAt: new Date().toISOString() };
  bookings.unshift(booking);
  await notifyOwner(
    `New studio booking ${booking.id}`,
    `Name: ${booking.name}\nPhone: ${booking.phone}\nSession: ${booking.session}\nDate: ${booking.date}`
  );
  res.status(201).json({ status: "received", booking });
});

app.get("/api/admin/orders", requireAdmin, (_req, res) => res.json({ orders, bookings }));

app.use((error, _req, res, _next) => {
  console.error(error);
  res.status(500).json({ error: "Server error" });
});

app.listen(process.env.PORT || 3000, () => {
  console.log(`Print Shop API listening on port ${process.env.PORT || 3000}`);
});
