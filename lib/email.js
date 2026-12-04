import "server-only";
import nodemailer from "nodemailer";
import { formatPKR, paymentLabel } from "./store";

let cachedTransport = null;

function getTransport() {
  if (!process.env.SMTP_HOST || !process.env.SMTP_USER || !process.env.SMTP_PASS) {
    return null;
  }
  if (!cachedTransport) {
    cachedTransport = nodemailer.createTransport({
      host: process.env.SMTP_HOST,
      port: Number(process.env.SMTP_PORT || 587),
      secure: process.env.SMTP_SECURE === "true",
      auth: {
        user: process.env.SMTP_USER,
        pass: process.env.SMTP_PASS,
      },
    });
  }
  return cachedTransport;
}

function siteUrl() {
  return (process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000").replace(/\/$/, "");
}

async function sendMail({ to, subject, html, text, from }) {
  const transport = getTransport();
  if (!transport) {
    if (process.env.NODE_ENV !== "test") {
      console.log(`[Email preview — configure SMTP_* in .env to send live]\nTo: ${to}\nSubject: ${subject}\n${text}`);
    }
    return { sent: false, preview: true };
  }
  try {
    await transport.sendMail({
      from: from || process.env.SMTP_FROM || `"Metal Canvas" <${process.env.SMTP_USER}>`,
      to,
      subject,
      html,
      text,
    });
    return { sent: true };
  } catch (err) {
    console.error("[Email error]", err.message);
    return { sent: false, error: err.message };
  }
}

export async function sendOrderConfirmationEmail(order, settings) {
  const orderLink = order.accessToken
    ? `${siteUrl()}/order/${order.orderNo}?token=${order.accessToken}`
    : `${siteUrl()}/order/${order.orderNo}`;

  const itemLines = order.items
    .map(
      (i) =>
        `<li><strong>${i.name}</strong>${i.variantLabel ? ` (${i.variantLabel})` : ""} × ${i.quantity} — ${formatPKR(i.price * i.quantity)}${i.customText ? `<br/><small>Custom text: ${i.customText}</small>` : ""}</li>`
    )
    .join("");

  const html = `
    <div style="font-family:sans-serif;max-width:600px;margin:auto;color:#1c1917">
      <h2>Shukriya, ${order.name}! Your order ${order.orderNo} is received.</h2>
      <p>Payment method: <strong>${paymentLabel(order.paymentMethod)}</strong>${order.paymentRef ? ` (TID: ${order.paymentRef})` : ""}</p>
      <p>Deliver to: ${order.address}, ${order.city}, ${order.province}</p>
      <ul>${itemLines}</ul>
      <p>
        Subtotal: ${formatPKR(order.subtotal)}<br/>
        ${order.discount > 0 ? `Discount (${order.couponCode}): -${formatPKR(order.discount)}<br/>` : ""}
        Delivery: ${order.shipping === 0 ? "Free" : formatPKR(order.shipping)}<br/>
        <strong>Total: ${formatPKR(order.total)}</strong>
      </p>
      <p><a href="${orderLink}">View your order</a> · Track anytime at ${siteUrl()}/track</p>
      <hr/>
      <p style="font-size:12px;color:#666">${settings.storeName} · ${settings.city} · WhatsApp ${settings.phone}</p>
    </div>
  `;

  const text = `Order ${order.orderNo} received. Total: ${formatPKR(order.total)}. View: ${orderLink}`;

  await sendMail({
    to: order.email,
    subject: `Order Confirmed: ${order.orderNo} · ${settings.storeName}`,
    html,
    text,
  });

  if (settings.email && settings.email !== order.email) {
    await sendMail({
      to: settings.email,
      subject: `New Order ${order.orderNo} (${formatPKR(order.total)}) — ${order.name}`,
      html: `<p>New order from <strong>${order.name}</strong> (${order.phone}, ${order.city}) for <strong>${formatPKR(order.total)}</strong>.</p><ul>${itemLines}</ul><p><a href="${siteUrl()}/admin/orders">Open Admin Orders</a></p>`,
      text: `New order ${order.orderNo} from ${order.name} (${order.phone}) — ${formatPKR(order.total)}.`,
    });
  }
}

export async function sendOrderStatusEmail(order, settings) {
  const trackingHtml =
    order.trackingNo
      ? `<p><strong>Courier:</strong> ${order.courier || "Courier"}<br/><strong>Tracking #:</strong> ${order.trackingNo}</p>`
      : "";
  const html = `
    <div style="font-family:sans-serif;max-width:600px;margin:auto;color:#1c1917">
      <h2>Order ${order.orderNo} update: ${order.status}</h2>
      <p>Assalam-o-Alaikum ${order.name}, your order status is now <strong>${order.status}</strong> (Payment: ${order.paymentStatus.replace("_", " ")}).</p>
      ${trackingHtml}
      <p>Track your order at <a href="${siteUrl()}/track">${siteUrl()}/track</a>.</p>
      <p style="font-size:12px;color:#666">${settings.storeName} · WhatsApp ${settings.phone}</p>
    </div>
  `;
  await sendMail({
    to: order.email,
    subject: `Order ${order.orderNo} is now ${order.status} · ${settings.storeName}`,
    html,
    text: `Order ${order.orderNo} status updated to ${order.status}.${order.trackingNo ? ` Tracking (${order.courier || "Courier"}): ${order.trackingNo}` : ""}`,
  });
}

export async function sendPasswordResetEmail(user, resetUrl, settings) {
  const html = `
    <div style="font-family:sans-serif;max-width:600px;margin:auto;color:#1c1917">
      <h2>Reset your ${settings.storeName} password</h2>
      <p>Assalam-o-Alaikum ${user.name},</p>
      <p>Click the link below to set a new password. This link expires in 1 hour.</p>
      <p><a href="${resetUrl}" style="display:inline-block;padding:10px 18px;background:#b8893a;color:#fff;text-decoration:none;border-radius:6px">Reset Password</a></p>
      <p style="font-size:12px;color:#666">If you did not request this, you can safely ignore this email.</p>
    </div>
  `;
  return sendMail({
    to: user.email,
    subject: `Reset your password · ${settings.storeName}`,
    html,
    text: `Reset your password here (expires in 1 hour): ${resetUrl}`,
  });
}

export async function sendContactNotificationEmail(msg, settings) {
  if (!settings.email) return;
  await sendMail({
    to: settings.email,
    subject: `New Inquiry: ${msg.subject} — ${msg.name}`,
    html: `<p><strong>From:</strong> ${msg.name} (${msg.email}${msg.phone ? `, ${msg.phone}` : ""})</p><p><strong>Subject:</strong> ${msg.subject}</p><p>${msg.message.replace(/\n/g, "<br/>")}</p>`,
    text: `From: ${msg.name} (${msg.email})\nSubject: ${msg.subject}\n\n${msg.message}`,
  });
}


export async function sendCustomRequestEmail(req, settings) {
  const html = `
    <div style="font-family:sans-serif;max-width:600px;margin:auto;color:#1c1917">
      <h2>Custom Design Request Received (${req.requestNo})</h2>
      <p>Assalam-o-Alaikum ${req.name}, we received your custom design brief for <strong>${req.itemType}</strong>.</p>
      <p>
        <strong>Dimensions:</strong> ${req.dimensions || "To be advised"}<br/>
        <strong>Finish / Material:</strong> ${req.finish || "Standard"} ${req.material ? `(${req.material})` : ""}<br/>
        <strong>Quantity:</strong> ${req.quantity}<br/>
        <strong>City:</strong> ${req.city}
      </p>
      <p><strong>Your notes:</strong><br/>${req.description.replace(/\n/g, "<br/>")}</p>
      <p>Our Lahore workshop team will review your brief and send a digital proof &amp; quote to <strong>${req.phone}</strong> on WhatsApp within 24 hours.</p>
      <p style="font-size:12px;color:#666">${settings.storeName} · ${settings.city} · WhatsApp ${settings.phone}</p>
    </div>
  `;
  await sendMail({
    to: req.email,
    subject: `Custom Design Request ${req.requestNo} · ${settings.storeName}`,
    html,
    text: `Custom design request ${req.requestNo} received for ${req.itemType}. We will send your quote on WhatsApp (${req.phone}).`,
  });

  if (settings.email && settings.email !== req.email) {
    await sendMail({
      to: settings.email,
      subject: `New Custom Design Brief ${req.requestNo} — ${req.itemType} (${req.name})`,
      html: `<p><strong>${req.name}</strong> (${req.phone}, ${req.city}) requested a custom <strong>${req.itemType}</strong>.</p><p>Dimensions: ${req.dimensions || "—"} · Finish: ${req.finish || "—"} · Qty: ${req.quantity}</p><p>${req.description.replace(/\n/g, "<br/>")}</p><p><a href="${siteUrl()}/admin/custom-orders">Open Custom Orders in Admin</a></p>`,
      text: `New custom request ${req.requestNo} from ${req.name} (${req.phone}) for ${req.itemType}.`,
    });
  }
}

export async function sendCustomQuoteEmail(req, settings) {
  const html = `
    <div style="font-family:sans-serif;max-width:600px;margin:auto;color:#1c1917">
      <h2>Update on Your Custom Design (${req.requestNo})</h2>
      <p>Assalam-o-Alaikum ${req.name},</p>
      <p>Your custom <strong>${req.itemType}</strong> request status is now <strong>${req.status.replace("_", " ")}</strong>.</p>
      ${req.quotedPrice ? `<p><strong>Quoted Price:</strong> ${formatPKR(req.quotedPrice)}</p>` : ""}
      ${req.adminNotes ? `<p><strong>Workshop Note:</strong><br/>${req.adminNotes.replace(/\n/g, "<br/>")}</p>` : ""}
      <p>Reply on WhatsApp (${settings.phone}) to approve the design or discuss any changes.</p>
    </div>
  `;
  await sendMail({
    to: req.email,
    subject: `Custom Design ${req.requestNo}: ${req.status.replace("_", " ")} · ${settings.storeName}`,
    html,
    text: `Update on ${req.requestNo}: ${req.status}${req.quotedPrice ? ` — Quote: ${formatPKR(req.quotedPrice)}` : ""}`,
  });
}
