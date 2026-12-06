import "server-only";
import nodemailer from "nodemailer";
import { courierTrackingUrl, formatPKR, paymentLabel } from "./store";
import { diagnoseSmtpError, getSmtpStatus, resolveSiteUrl, resolveSmtpConfig } from "./email-config";

let cachedTransport = null;
let cachedSignature = "";

function getTransport() {
  const cfg = resolveSmtpConfig(process.env);
  if (!cfg.configured) return null;
  const sig = `${cfg.host}|${cfg.port}|${cfg.secure}|${cfg.user}|${cfg.pass.length}`;
  if (!cachedTransport || cachedSignature !== sig) {
    cachedSignature = sig;
    cachedTransport = nodemailer.createTransport({
      host: cfg.host,
      port: cfg.port,
      secure: cfg.secure,
      connectionTimeout: 12_000,
      greetingTimeout: 12_000,
      socketTimeout: 15_000,
      auth: {
        user: cfg.user,
        pass: cfg.pass,
      },
    });
  }
  return cachedTransport;
}

function siteUrl() {
  return resolveSiteUrl(process.env);
}

function esc(str) {
  return String(str ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function emailLayout({ title, bodyHtml, settings }) {
  const brand = esc(settings?.storeName || "Metal Canvas");
  const city = esc(settings?.city || "Lahore, Pakistan");
  const email = esc(settings?.email || "hello@metalcanvas.pk");
  const url = siteUrl();
  return `
    <div style="font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;max-width:600px;margin:0 auto;background:#faf8f5;border:1px solid #e7e1d8;border-radius:12px;overflow:hidden;color:#1c1917">
      <div style="background:#1c1917;color:#f5f0e8;padding:20px 24px">
        <div style="font-size:12px;letter-spacing:0.14em;text-transform:uppercase;color:#d4a853">${brand}</div>
        <h2 style="margin:6px 0 0;font-size:20px;font-weight:600;color:#ffffff">${title}</h2>
      </div>
      <div style="padding:24px;line-height:1.6;font-size:15px">
        ${bodyHtml}
      </div>
      <div style="padding:16px 24px;background:#f3efe9;border-top:1px solid #e7e1d8;font-size:12px;color:#57534e">
        <strong>${brand}</strong> · ${city} · <a href="${url}/track" style="color:#9a6b24">Track Order</a> · <a href="${url}/account" style="color:#9a6b24">My Account</a> · <a href="mailto:${email}" style="color:#9a6b24">${email}</a>
      </div>
    </div>
  `;
}

function ctaButton(href, label) {
  return `<p style="margin:18px 0"><a href="${href}" style="display:inline-block;padding:11px 22px;background:#b8893a;color:#ffffff;text-decoration:none;border-radius:8px;font-weight:600">${esc(label)}</a></p>`;
}

async function sendMail({ to, subject, html, text, from, replyTo }) {
  const cfg = resolveSmtpConfig(process.env);
  const transport = getTransport();
  if (!transport) {
    if (process.env.NODE_ENV !== "test") {
      console.log(`[Email preview — configure SMTP_* env vars to send live]\nTo: ${to}\nSubject: ${subject}\n${text}`);
    }
    return { sent: false, preview: true, error: `Missing env vars: ${cfg.missingVars.join(", ")}` };
  }
  try {
    const info = await transport.sendMail({
      from: from || cfg.from,
      to,
      subject,
      html,
      text,
      ...(replyTo ? { replyTo } : {}),
    });
    return { sent: true, messageId: info.messageId, accepted: info.accepted || [] };
  } catch (err) {
    console.error("[Email error]", err.message);
    return { sent: false, error: err.message, code: err.code || null, hint: diagnoseSmtpError(err, cfg) };
  }
}

export { getSmtpStatus };

export async function verifySmtpConnection() {
  const cfg = resolveSmtpConfig(process.env);
  const status = getSmtpStatus(process.env);
  if (!cfg.configured) {
    return {
      ok: false,
      status,
      error: `SMTP is not fully configured. Missing: ${cfg.missingVars.join(", ")}`,
      hint: "Set SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS, and SMTP_FROM in Heroku Config Vars.",
    };
  }
  const transport = getTransport();
  try {
    await transport.verify();
    return { ok: true, status, message: `Connected and authenticated to ${cfg.host}:${cfg.port} successfully.` };
  } catch (err) {
    return {
      ok: false,
      status,
      error: err?.message || "SMTP verification failed.",
      code: err?.code || null,
      hint: diagnoseSmtpError(err, cfg),
    };
  }
}

export async function sendTestEmail(to, settings) {
  const status = getSmtpStatus(process.env);
  const html = emailLayout({
    title: "Live SMTP Email Test Successful",
    settings,
    bodyHtml: `
      <p>Assalam-o-Alaikum!</p>
      <p>Your live email automation for <strong>${esc(settings.storeName)}</strong> is connected and working properly.</p>
      <p style="font-size:13px;color:#57534e">
        <strong>SMTP Host:</strong> ${esc(status.host || "—")}:${status.port} (${status.secure ? "SSL/TLS" : "STARTTLS"})<br/>
        <strong>Site URL:</strong> ${esc(status.siteUrl)}<br/>
        <strong>Tested at:</strong> ${new Date().toUTCString()}
      </p>
      ${ctaButton(`${siteUrl()}/admin`, "Open Admin Dashboard")}
    `,
  });
  return sendMail({
    to,
    subject: `Live Email Test ✓ · ${settings.storeName}`,
    html,
    text: `Live SMTP test successful for ${settings.storeName} at ${new Date().toUTCString()}.`,
  });
}

export async function sendRegistrationOtpEmail({ name, email, code, expiresMinutes = 10 }, settings) {
  const spaced = String(code || "").length === 6 ? `${String(code).slice(0, 3)} ${String(code).slice(3)}` : String(code || "");
  const html = emailLayout({
    title: "Verify Your Email Address",
    settings,
    bodyHtml: `
      <p>Assalam-o-Alaikum ${esc(name || "there")},</p>
      <p>Use the verification code below to confirm your email and complete creating your <strong>${esc(settings.storeName)}</strong> account:</p>
      <div style="margin:22px 0;padding:18px 20px;background:#ffffff;border:2px solid #b8893a;border-radius:10px;text-align:center">
        <div style="font-size:11px;letter-spacing:0.16em;text-transform:uppercase;color:#78716c;margin-bottom:6px">Email Verification Code</div>
        <div style="font-size:32px;font-weight:700;letter-spacing:0.24em;color:#1c1917;font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace">${esc(spaced)}</div>
      </div>
      <p style="font-size:13.5px;color:#57534e">This code expires in <strong>${Number(expiresMinutes) || 10} minutes</strong> and can only be used once. After verifying, you will be redirected to log in with your email and password.</p>
      <p style="font-size:12.5px;color:#78716c">If you did not try to register an account on ${esc(settings.storeName)}, you can safely ignore this email.</p>
    `,
  });
  return sendMail({
    to: email,
    subject: `${code} is your ${settings.storeName} verification code`,
    html,
    text: `Assalam-o-Alaikum ${name || "there"},\n\nYour ${settings.storeName} email verification code is: ${code}\n\nThis code expires in ${Number(expiresMinutes) || 10} minutes. Enter it on the registration screen to activate your account, then log in with your email and password.\n\nIf you did not request this, ignore this email.`,
  });
}

export async function sendWelcomeEmail(user, settings) {
  const html = emailLayout({
    title: `Welcome to ${esc(settings.storeName)}`,
    settings,
    bodyHtml: `
      <p>Assalam-o-Alaikum ${esc(user.name)},</p>
      <p>Your email is verified and your <strong>${esc(settings.storeName)}</strong> account is ready! Log in anytime with your email and password to browse collections, track orders in real time, and manage custom design quotes directly online.</p>
      ${ctaButton(`${siteUrl()}/login`, "Log In to Metal Canvas")}
    `,
  });
  return sendMail({
    to: user.email,
    subject: `Welcome to ${settings.storeName}!`,
    html,
    text: `Welcome to ${settings.storeName}, ${user.name}! Your account is verified — log in at ${siteUrl()}/login`,
  });
}

export async function sendOrderConfirmationEmail(order, settings) {
  const orderLink = order.accessToken
    ? `${siteUrl()}/order/${order.orderNo}?token=${order.accessToken}`
    : `${siteUrl()}/order/${order.orderNo}`;

  const itemLines = order.items
    .map(
      (i) =>
        `<li><strong>${esc(i.name)}</strong>${i.variantLabel ? ` (${esc(i.variantLabel)})` : ""} × ${i.quantity} — ${formatPKR(i.price * i.quantity)}${i.customText ? `<br/><small>Custom: ${esc(i.customText)}</small>` : ""}</li>`
    )
    .join("");

  const cardText = order.cardLast4 ? ` (${esc(order.cardBrand || "Card")} •••• ${esc(order.cardLast4)})` : "";
  const payStatusNote =
    order.paymentStatus === "PAID"
      ? `<span style="color:#15803d;font-weight:600">PAID &amp; AUTO-CONFIRMED</span>`
      : esc(order.paymentStatus.replace("_", " "));

  const html = emailLayout({
    title: `Order ${esc(order.orderNo)} Received`,
    settings,
    bodyHtml: `
      <p>Shukriya, <strong>${esc(order.name)}</strong>! Your order <strong>${esc(order.orderNo)}</strong> is received.</p>
      <p>
        <strong>Payment:</strong> ${esc(paymentLabel(order.paymentMethod))}${cardText} — ${payStatusNote}
        ${order.paymentRef ? `<br/><strong>Reference / TID:</strong> ${esc(order.paymentRef)}` : ""}
      </p>
      <p><strong>Deliver to:</strong> ${esc(order.address)}, ${esc(order.city)}, ${esc(order.province)}</p>
      <ul>${itemLines}</ul>
      <p>
        Subtotal: ${formatPKR(order.subtotal)}<br/>
        ${order.discount > 0 ? `Discount (${esc(order.couponCode)}): −${formatPKR(order.discount)}<br/>` : ""}
        Delivery: ${order.shipping === 0 ? "Free" : formatPKR(order.shipping)}<br/>
        <strong>Total: ${formatPKR(order.total)}</strong>
      </p>
      ${ctaButton(orderLink, "View Order & Printable Invoice")}
      <p style="font-size:13px;color:#57534e">Track status anytime at <a href="${siteUrl()}/track?orderNo=${encodeURIComponent(order.orderNo)}">${siteUrl()}/track</a>.</p>
    `,
  });

  const text = `Order ${order.orderNo} received (${paymentLabel(order.paymentMethod)} — ${order.paymentStatus}). Total: ${formatPKR(order.total)}. View: ${orderLink}`;

  await sendMail({
    to: order.email,
    subject: `Order ${order.status === "CONFIRMED" ? "Confirmed" : "Received"}: ${order.orderNo} · ${settings.storeName}`,
    html,
    text,
  });

  if (settings.email && settings.email.toLowerCase() !== order.email.toLowerCase()) {
    await sendMail({
      to: settings.email,
      subject: `New Order ${order.orderNo} (${formatPKR(order.total)} · ${order.paymentStatus}) — ${order.name}`,
      html: emailLayout({
        title: `New Order ${esc(order.orderNo)}`,
        settings,
        bodyHtml: `
          <p><strong>${esc(order.name)}</strong> (${esc(order.phone)}, ${esc(order.city)}) placed an order for <strong>${formatPKR(order.total)}</strong>.</p>
          <p><strong>Payment:</strong> ${esc(paymentLabel(order.paymentMethod))}${cardText} (${esc(order.paymentStatus)})${order.paymentRef ? ` · Ref: ${esc(order.paymentRef)}` : ""}</p>
          <ul>${itemLines}</ul>
          ${ctaButton(`${siteUrl()}/admin/orders`, "Manage in Admin Orders")}
        `,
      }),
      text: `New order ${order.orderNo} from ${order.name} (${order.phone}) — ${formatPKR(order.total)}.`,
    });
  }
}

export async function sendOrderStatusEmail(order, settings) {
  const trackUrl = courierTrackingUrl(order.courier, order.trackingNo);
  const trackingHtml = order.trackingNo
    ? `<p><strong>Courier:</strong> ${esc(order.courier || "Courier")}<br/><strong>Tracking #:</strong> ${esc(order.trackingNo)}${trackUrl ? ` · <a href="${trackUrl}" style="color:#9a6b24">Track live with ${esc(order.courier)} →</a>` : ""}</p>`
    : "";

  const html = emailLayout({
    title: `Order ${esc(order.orderNo)} Update: ${esc(order.status)}`,
    settings,
    bodyHtml: `
      <p>Assalam-o-Alaikum ${esc(order.name)},</p>
      <p>Your order <strong>${esc(order.orderNo)}</strong> status is now <strong>${esc(order.status)}</strong> (Payment: ${esc(order.paymentStatus.replace("_", " "))}).</p>
      ${trackingHtml}
      ${ctaButton(`${siteUrl()}/track?orderNo=${encodeURIComponent(order.orderNo)}`, "Track Your Order Online")}
    `,
  });

  await sendMail({
    to: order.email,
    subject: `Order ${order.orderNo} is now ${order.status} · ${settings.storeName}`,
    html,
    text: `Order ${order.orderNo} status updated to ${order.status}.${order.trackingNo ? ` Tracking (${order.courier || "Courier"}): ${order.trackingNo}` : ""}`,
  });
}

export async function sendOrderCancelledEmail(order, byCustomer, settings) {
  const who = byCustomer ? "at your request" : "by our store team";
  const html = emailLayout({
    title: `Order ${esc(order.orderNo)} Cancelled`,
    settings,
    bodyHtml: `
      <p>Assalam-o-Alaikum ${esc(order.name)},</p>
      <p>Your order <strong>${esc(order.orderNo)}</strong> (${formatPKR(order.total)}) has been cancelled ${who}. Reserved items have been returned to inventory.</p>
      ${order.paymentStatus === "PAID" ? `<p>If you paid online, our team will process your refund back to your original payment method within 3–5 working days.</p>` : ""}
      ${ctaButton(`${siteUrl()}/shop`, "Browse Storefront")}
    `,
  });
  await sendMail({
    to: order.email,
    subject: `Order ${order.orderNo} Cancelled · ${settings.storeName}`,
    html,
    text: `Order ${order.orderNo} has been cancelled.`,
  });

  if (byCustomer && settings.email && settings.email.toLowerCase() !== order.email.toLowerCase()) {
    await sendMail({
      to: settings.email,
      subject: `Customer Cancelled Order ${order.orderNo} (${formatPKR(order.total)})`,
      html: emailLayout({
        title: `Order ${esc(order.orderNo)} Cancelled by Customer`,
        settings,
        bodyHtml: `
          <p><strong>${esc(order.name)}</strong> (${esc(order.email)}) cancelled pending order <strong>${esc(order.orderNo)}</strong> online. Inventory has been automatically restored.</p>
          ${ctaButton(`${siteUrl()}/admin/orders`, "View Orders")}
        `,
      }),
      text: `Customer ${order.name} cancelled order ${order.orderNo}. Stock restored automatically.`,
    });
  }
}

export async function sendPasswordResetEmail(user, resetUrl, settings) {
  const html = emailLayout({
    title: "Reset Your Password",
    settings,
    bodyHtml: `
      <p>Assalam-o-Alaikum ${esc(user.name)},</p>
      <p>Click the button below to set a new password. This link expires in 1 hour.</p>
      ${ctaButton(resetUrl, "Reset Password")}
      <p style="font-size:12px;color:#57534e">If you did not request this, you can safely ignore this email.</p>
    `,
  });
  return sendMail({
    to: user.email,
    subject: `Reset your password · ${settings.storeName}`,
    html,
    text: `Reset your password here (expires in 1 hour): ${resetUrl}`,
  });
}

export async function sendContactNotificationEmail(msg, settings) {
  if (settings.email) {
    await sendMail({
      to: settings.email,
      replyTo: msg.email,
      subject: `New Inquiry: ${msg.subject} — ${msg.name}`,
      html: emailLayout({
        title: `New Website Inquiry`,
        settings,
        bodyHtml: `
          <p><strong>From:</strong> ${esc(msg.name)} (${esc(msg.email)}${msg.phone ? `, ${esc(msg.phone)}` : ""})</p>
          <p><strong>Subject:</strong> ${esc(msg.subject)}</p>
          <p style="white-space:pre-wrap;background:#fff;padding:12px;border-radius:8px;border:1px solid #e7e1d8">${esc(msg.message)}</p>
          ${ctaButton(`${siteUrl()}/admin/messages`, "Reply Directly in Admin Panel")}
        `,
      }),
      text: `From: ${msg.name} (${msg.email})\nSubject: ${msg.subject}\n\n${msg.message}`,
    });
  }

  // Automatic acknowledgment to customer
  await sendMail({
    to: msg.email,
    subject: `We received your message: ${msg.subject} · ${settings.storeName}`,
    html: emailLayout({
      title: "Message Received",
      settings,
      bodyHtml: `
        <p>Assalam-o-Alaikum ${esc(msg.name)},</p>
        <p>Shukriya for reaching out to <strong>${esc(settings.storeName)}</strong>. We have logged your message regarding <strong>${esc(msg.subject)}</strong> and will reply by email shortly.</p>
      `,
    }),
    text: `Thank you ${msg.name}, we received your inquiry "${msg.subject}" and will reply by email shortly.`,
  });
}

export async function sendContactReplyEmail(msg, replyText, settings) {
  const html = emailLayout({
    title: `Re: ${esc(msg.subject)}`,
    settings,
    bodyHtml: `
      <p>Assalam-o-Alaikum ${esc(msg.name)},</p>
      <p style="white-space:pre-wrap">${esc(replyText)}</p>
      <hr style="border:none;border-top:1px solid #e7e1d8;margin:20px 0"/>
      <p style="font-size:13px;color:#57534e"><strong>Your original message:</strong><br/>${esc(msg.message)}</p>
    `,
  });
  return sendMail({
    to: msg.email,
    replyTo: settings.email || undefined,
    subject: `Re: ${msg.subject} · ${settings.storeName}`,
    html,
    text: `${replyText}\n\n---\nYour original message:\n${msg.message}`,
  });
}

export async function sendCustomRequestEmail(req, settings) {
  const trackLink = `${siteUrl()}/track?orderNo=${encodeURIComponent(req.requestNo)}`;
  const html = emailLayout({
    title: `Custom Design Request ${esc(req.requestNo)}`,
    settings,
    bodyHtml: `
      <p>Assalam-o-Alaikum ${esc(req.name)}, we received your custom design brief for <strong>${esc(req.itemType)}</strong>.</p>
      <p>
        <strong>Dimensions:</strong> ${esc(req.dimensions || "To be advised")}<br/>
        <strong>Finish / Material:</strong> ${esc(req.finish || "Standard")} ${req.material ? `(${esc(req.material)})` : ""}<br/>
        <strong>Quantity:</strong> ${req.quantity}<br/>
        <strong>City:</strong> ${esc(req.city)}
      </p>
      <p><strong>Your notes:</strong><br/>${esc(req.description).replace(/\n/g, "<br/>")}</p>
      <p>Our Lahore workshop will review your brief and post your digital proof &amp; PKR quote directly on the website. You will get an email notification as soon as it is ready to approve and pay online.</p>
      ${ctaButton(trackLink, "Track & Manage Request Online")}
    `,
  });
  await sendMail({
    to: req.email,
    subject: `Custom Design Request ${req.requestNo} · ${settings.storeName}`,
    html,
    text: `Custom design request ${req.requestNo} received for ${req.itemType}. Track online anytime at ${trackLink}`,
  });

  if (settings.email && settings.email.toLowerCase() !== req.email.toLowerCase()) {
    await sendMail({
      to: settings.email,
      subject: `New Custom Design Brief ${req.requestNo} — ${req.itemType} (${req.name})`,
      html: emailLayout({
        title: `New Custom Brief ${esc(req.requestNo)}`,
        settings,
        bodyHtml: `
          <p><strong>${esc(req.name)}</strong> (${esc(req.phone)}, ${esc(req.city)}) requested a custom <strong>${esc(req.itemType)}</strong>.</p>
          <p>Dimensions: ${esc(req.dimensions || "—")} · Finish: ${esc(req.finish || "—")} · Qty: ${req.quantity}</p>
          <p>${esc(req.description).replace(/\n/g, "<br/>")}</p>
          ${ctaButton(`${siteUrl()}/admin/custom-orders`, "Post Quote & Proof in Admin")}
        `,
      }),
      text: `New custom request ${req.requestNo} from ${req.name} (${req.phone}) for ${req.itemType}.`,
    });
  }
}

export async function sendCustomQuoteEmail(req, settings) {
  const trackLink = `${siteUrl()}/track?orderNo=${encodeURIComponent(req.requestNo)}`;
  const courierLink = courierTrackingUrl(req.courier, req.trackingNo);
  const html = emailLayout({
    title: `Update on Custom Design ${esc(req.requestNo)}`,
    settings,
    bodyHtml: `
      <p>Assalam-o-Alaikum ${esc(req.name)},</p>
      <p>Your custom <strong>${esc(req.itemType)}</strong> request status is now <strong>${esc(req.status.replace("_", " "))}</strong>.</p>
      ${req.quotedPrice ? `<p style="font-size:18px"><strong>Quoted Price: ${formatPKR(req.quotedPrice)}</strong></p>` : ""}
      ${req.proofImage ? `<p><strong>Digital Workshop Proof Ready:</strong> Open the link below to inspect your digital proof image.</p>` : ""}
      ${req.adminNotes ? `<p><strong>Workshop Note:</strong><br/>${esc(req.adminNotes).replace(/\n/g, "<br/>")}</p>` : ""}
      ${req.trackingNo ? `<p><strong>Courier Dispatch:</strong> ${esc(req.courier || "Courier")} · Tracking #: <strong>${esc(req.trackingNo)}</strong>${courierLink ? ` (<a href="${courierLink}" style="color:#9a6b24">Track parcel →</a>)` : ""}</p>` : ""}
      ${ctaButton(trackLink, req.status === "QUOTED" && req.quotedPrice ? "Review Proof, Approve & Pay Online" : "View Custom Design Online")}
      <p style="font-size:13px;color:#57534e">You can message our workshop team, approve your quote, and pay with 1-Click Card, Easypaisa, or Bank Transfer directly on the website.</p>
    `,
  });
  await sendMail({
    to: req.email,
    subject: `Custom Design ${req.requestNo}: ${req.status.replace("_", " ")} · ${settings.storeName}`,
    html,
    text: `Update on ${req.requestNo}: ${req.status}${req.quotedPrice ? ` — Quote: ${formatPKR(req.quotedPrice)}` : ""}. Manage online: ${trackLink}`,
  });
}

export async function sendCustomPaidEmail(req, settings) {
  const trackLink = `${siteUrl()}/track?orderNo=${encodeURIComponent(req.requestNo)}`;
  const cardText = req.cardLast4 ? ` (${esc(req.cardBrand || "Card")} •••• ${esc(req.cardLast4)})` : "";
  await sendMail({
    to: req.email,
    subject: `Custom Design ${req.requestNo} Approved & Payment Recorded · ${settings.storeName}`,
    html: emailLayout({
      title: `Custom Order ${esc(req.requestNo)} Approved`,
      settings,
      bodyHtml: `
        <p>Shukriya, ${esc(req.name)}! You have approved the quote for <strong>${esc(req.itemType)}</strong> (${formatPKR(req.quotedPrice || req.paidAmount || 0)}).</p>
        <p><strong>Payment:</strong> ${esc(paymentLabel(req.paymentMethod))}${cardText} — <strong>${esc((req.paymentStatus || "").replace("_", " "))}</strong>${req.paymentRef ? ` (Ref: ${esc(req.paymentRef)})` : ""}</p>
        ${ctaButton(trackLink, "Track Production Progress")}
      `,
    }),
    text: `Custom design ${req.requestNo} approved. Payment: ${paymentLabel(req.paymentMethod)} (${req.paymentStatus}). Track: ${trackLink}`,
  });

  if (settings.email && settings.email.toLowerCase() !== req.email.toLowerCase()) {
    await sendMail({
      to: settings.email,
      subject: `Custom Quote Approved & ${req.paymentStatus}: ${req.requestNo} (${formatPKR(req.quotedPrice || 0)})`,
      html: emailLayout({
        title: `Custom Design ${esc(req.requestNo)} Approved Online`,
        settings,
        bodyHtml: `
          <p><strong>${esc(req.name)}</strong> approved quote <strong>${formatPKR(req.quotedPrice || 0)}</strong> via <strong>${esc(paymentLabel(req.paymentMethod))}</strong>${cardText} (${esc(req.paymentStatus)}).</p>
          ${req.paymentRef ? `<p><strong>Payment Ref / TID:</strong> ${esc(req.paymentRef)}</p>` : ""}
          ${ctaButton(`${siteUrl()}/admin/custom-orders`, "Move to Production in Admin")}
        `,
      }),
      text: `${req.name} approved custom design ${req.requestNo} (${formatPKR(req.quotedPrice || 0)}) via ${paymentLabel(req.paymentMethod)}.`,
    });
  }
}

export async function sendCustomMessageEmail(req, message, settings) {
  const isFromAdmin = message.senderRole === "ADMIN";
  const recipient = isFromAdmin ? req.email : settings.email;
  if (!recipient) return;
  const link = isFromAdmin ? `${siteUrl()}/track?orderNo=${encodeURIComponent(req.requestNo)}` : `${siteUrl()}/admin/custom-orders`;
  await sendMail({
    to: recipient,
    subject: `New message on Custom Design ${req.requestNo} · ${settings.storeName}`,
    html: emailLayout({
      title: `Message on ${esc(req.requestNo)}`,
      settings,
      bodyHtml: `
        <p><strong>${esc(message.senderName)}</strong> (${isFromAdmin ? "Workshop Team" : "Customer"}) sent a message regarding <strong>${esc(req.itemType)}</strong>:</p>
        <p style="white-space:pre-wrap;background:#fff;padding:12px;border-radius:8px;border:1px solid #e7e1d8">${esc(message.body)}</p>
        ${ctaButton(link, isFromAdmin ? "Reply Online" : "Reply in Admin Panel")}
      `,
    }),
    text: `New message from ${message.senderName} on ${req.requestNo}: ${message.body}\nReply at: ${link}`,
  });
}

export async function sendBackInStockEmail(email, product, variantLabel, settings) {
  const link = `${siteUrl()}/product/${encodeURIComponent(product.slug)}`;
  return sendMail({
    to: email,
    subject: `Back in Stock: ${product.name} · ${settings.storeName}`,
    html: emailLayout({
      title: "Back in Stock!",
      settings,
      bodyHtml: `
        <p>Good news! <strong>${esc(product.name)}</strong>${variantLabel ? ` (${esc(variantLabel)})` : ""} is back in stock at <strong>${esc(settings.storeName)}</strong>.</p>
        <p><strong>Price:</strong> ${formatPKR(product.price)}</p>
        ${ctaButton(link, "Buy Now — 1-Click Checkout")}
      `,
    }),
    text: `${product.name} is back in stock! Order now at ${link}`,
  });
}
