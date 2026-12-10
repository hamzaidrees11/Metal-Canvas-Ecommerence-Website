import "server-only";
import nodemailer from "nodemailer";
import {
  computeCustomPaymentSplit,
  courierTrackingUrl,
  customPaymentStatusLabel,
  customStatusLabel,
  formatPKR,
  paymentLabel,
  splitCustomBrief,
} from "./store";
import { calculateCustomReceiptTotals, splitAdminNotesAndReceipt } from "./custom-receipt";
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
  const brief = splitCustomBrief(req.description);
  const specLines = [
    req.dimensions ? `<strong>Dimensions:</strong> ${esc(req.dimensions)}` : "",
    req.finish ? `<strong>Finish:</strong> ${esc(req.finish)}${req.material ? ` (${esc(req.material)})` : ""}` : "",
    req.quantity > 1 ? `<strong>Quantity:</strong> ${req.quantity}` : "",
    `<strong>City:</strong> ${esc(req.city)}`,
  ].filter(Boolean);
  const refLinkHtml = brief.referenceLink
    ? `<p><strong>Reference Link:</strong> <a href="${esc(brief.referenceLink)}" style="color:#9a6b24">${esc(brief.referenceLink)}</a></p>`
    : "";

  const html = emailLayout({
    title: `Custom Design Request ${esc(req.requestNo)}`,
    settings,
    bodyHtml: `
      <p>Assalam-o-Alaikum ${esc(req.name)}, we received your custom design brief for <strong>${esc(req.itemType)}</strong>.</p>
      <p>${specLines.join("<br/>")}</p>
      <p><strong>Your details:</strong><br/>${esc(brief.text).replace(/\n/g, "<br/>")}</p>
      ${refLinkHtml}
      <p>Our workshop will review your brief and post your digital proof &amp; PKR quote directly on the website. To start crafting, a <strong>mandatory 60% advance</strong> is payable online, and the remaining <strong>40% balance</strong> is payable once your custom product is ready prior to dispatch.</p>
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
          <p>${esc(brief.text).replace(/\n/g, "<br/>")}</p>
          ${refLinkHtml}
          ${ctaButton(`${siteUrl()}/admin/custom-orders`, "Post Quote & Proof in Admin")}
        `,
      }),
      text: `New custom request ${req.requestNo} from ${req.name} (${req.phone}) for ${req.itemType}.`,
    });
  }
}

export async function sendCustomQuoteEmail(req, settings) {
  const trackLink = `${siteUrl()}/track?orderNo=${encodeURIComponent(req.requestNo)}`;
  const { notes: plainNotes, receipt } = splitAdminNotesAndReceipt(req.adminNotes);
  const receiptTotals = receipt ? calculateCustomReceiptTotals(receipt) : null;
  const effectiveTotal = receiptTotals?.grandTotal || req.quotedPrice || 0;
  const split = effectiveTotal > 0 ? computeCustomPaymentSplit(effectiveTotal) : null;
  const isReadyForBalance = req.status === "READY_FOR_BALANCE" && req.paymentStatus === "ADVANCE_PAID";
  const ctaLabel =
    isReadyForBalance && split
      ? `Pay Remaining 40% Balance (${formatPKR(split.balanceAmount)})`
      : req.status === "QUOTED" && split
      ? `View Original Receipt & Pay 60% Advance (${formatPKR(split.advanceAmount)})`
      : "View Official Receipt Online";

  const receiptHtml =
    receipt && receiptTotals
      ? `
      <div style="background:#ffffff;border:1.5px solid #c9a66b;border-radius:10px;padding:18px;margin:16px 0">
        <div style="display:flex;justify-content:space-between;align-items:flex-start;border-bottom:1.5px solid #1f1b16;padding-bottom:10px;margin-bottom:12px">
          <div>
            <div style="font-size:11px;letter-spacing:0.14em;text-transform:uppercase;color:#9a6b24;font-weight:700">ORIGINAL WORKSHOP RECEIPT</div>
            <div style="font-size:18px;font-weight:800;color:#1f1b16;margin-top:2px">${esc(settings.storeName || "Metal Canvas")}</div>
            <div style="font-size:12px;color:#57534e">${esc(settings.city || "")} · ${esc(settings.phone || "")} · ${esc(settings.email || "")}</div>
          </div>
          <div style="text-align:right;font-size:12px;color:#44403c">
            <div><strong>Receipt #:</strong> ${esc(receipt.receiptNo || req.requestNo)}</div>
            <div><strong>Order Ref:</strong> ${esc(req.requestNo)}</div>
            <div><strong>City:</strong> ${esc(receipt.shippingCity || req.city)}</div>
            ${receipt.estimatedDays ? `<div><strong>Est. Time:</strong> ${esc(receipt.estimatedDays)}</div>` : ""}
          </div>
        </div>

        <div style="font-size:13px;margin-bottom:12px;color:#292524">
          <strong>Customer:</strong> ${esc(req.name)} (${esc(req.phone)})<br/>
          <strong>Custom Product:</strong> ${esc(req.itemType)}
        </div>

        ${receiptTotals.sections
          .map(
            (sec) => `
          <div style="margin-bottom:12px">
            <div style="background:#f5f0e6;color:#1f1b16;font-weight:700;font-size:12px;text-transform:uppercase;letter-spacing:0.06em;padding:6px 8px;border-radius:4px">
              ${esc(sec.title)}
            </div>
            <table style="width:100%;border-collapse:collapse;font-size:13px;margin-top:4px">
              <thead>
                <tr style="border-bottom:1px solid #e7e1d8;color:#78716c;font-size:11px;text-transform:uppercase">
                  <th style="text-align:left;padding:5px 4px">Item / Expense</th>
                  <th style="text-align:right;padding:5px 4px">Qty</th>
                  <th style="text-align:right;padding:5px 4px">Rate</th>
                  <th style="text-align:right;padding:5px 4px">Amount</th>
                </tr>
              </thead>
              <tbody>
                ${sec.items
                  .map(
                    (it) => `
                  <tr style="border-bottom:1px solid #f0ece4">
                    <td style="padding:6px 4px;color:#1f1b16">${esc(it.name)}</td>
                    <td style="padding:6px 4px;text-align:right;color:#57534e">${esc(it.qty)}${it.unit ? ` ${esc(it.unit)}` : ""}</td>
                    <td style="padding:6px 4px;text-align:right;color:#57534e">${formatPKR(it.unitPrice)}</td>
                    <td style="padding:6px 4px;text-align:right;font-weight:600;color:#1f1b16">${formatPKR(it.lineTotal)}</td>
                  </tr>`
                  )
                  .join("")}
                <tr>
                  <td colspan="3" style="padding:6px 4px;text-align:right;font-size:12px;color:#57534e"><strong>${esc(sec.title)} Subtotal</strong></td>
                  <td style="padding:6px 4px;text-align:right;font-weight:700;color:#1f1b16">${formatPKR(sec.subtotal)}</td>
                </tr>
              </tbody>
            </table>
          </div>`
          )
          .join("")}

        <table style="width:100%;border-collapse:collapse;font-size:13px;border-top:1.5px solid #1f1b16;margin-top:8px">
          <tr>
            <td style="padding:6px 4px;color:#57534e">Materials, Machinery &amp; Services Subtotal</td>
            <td style="padding:6px 4px;text-align:right;font-weight:600">${formatPKR(receiptTotals.itemsSubtotal)}</td>
          </tr>
          <tr>
            <td style="padding:6px 4px;color:#57534e">Delivery / Shipping (${esc(receipt.shippingCity || req.city)})</td>
            <td style="padding:6px 4px;text-align:right;font-weight:600">${receiptTotals.shippingCost === 0 ? "Free" : formatPKR(receiptTotals.shippingCost)}</td>
          </tr>
          ${
            receiptTotals.discount > 0
              ? `<tr>
                  <td style="padding:6px 4px;color:#15803d">Workshop Discount</td>
                  <td style="padding:6px 4px;text-align:right;font-weight:600;color:#15803d">−${formatPKR(receiptTotals.discount)}</td>
                </tr>`
              : ""
          }
          <tr style="border-top:1px solid #d6cec2;font-size:16px">
            <td style="padding:9px 4px;font-weight:800;color:#1f1b16">Grand Total (PKR)</td>
            <td style="padding:9px 4px;text-align:right;font-weight:800;color:#1f1b16">${formatPKR(receiptTotals.grandTotal)}</td>
          </tr>
        </table>

        ${
          split
            ? `<div style="background:#faf7f2;border:1px solid #e7e1d8;border-radius:6px;padding:10px 12px;margin-top:10px;font-size:13px">
                <div><strong>Stage 1 — 60% Mandatory Advance:</strong> ${formatPKR(split.advanceAmount)} (starts workshop fabrication)</div>
                <div style="margin-top:4px"><strong>Stage 2 — 40% Final Balance:</strong> ${formatPKR(split.balanceAmount)} (payable when product is ready)</div>
              </div>`
            : ""
        }
        ${receipt.receiptNote ? `<p style="font-size:12px;color:#57534e;margin:10px 0 0">${esc(receipt.receiptNote)}</p>` : ""}
      </div>`
      : split
      ? `<div style="background:#fff;border:1px solid #e7e1d8;border-radius:8px;padding:12px 14px;margin:14px 0">
          <div style="font-size:17px"><strong>Total Quote: ${formatPKR(split.total)}</strong></div>
          <div style="margin-top:6px;font-size:14px">
            • <strong>Stage 1 — 60% Mandatory Advance:</strong> ${formatPKR(split.advanceAmount)} (required to start crafting)<br/>
            • <strong>Stage 2 — 40% Final Balance:</strong> ${formatPKR(split.balanceAmount)} (payable when product is ready before dispatch)
          </div>
        </div>`
      : "";

  const html = emailLayout({
    title: isReadyForBalance
      ? `Your Custom Piece ${esc(req.requestNo)} Is Ready!`
      : receipt
      ? `Official Receipt & Quote · ${esc(req.requestNo)}`
      : `Update on Custom Design ${esc(req.requestNo)}`,
    settings,
    bodyHtml: `
      <p>Assalam-o-Alaikum ${esc(req.name)},</p>
      <p>Your custom <strong>${esc(req.itemType)}</strong> status is now <strong>${esc(customStatusLabel(req.status))}</strong> (Payment: <strong>${esc(customPaymentStatusLabel(req.paymentStatus))}</strong>).</p>
      ${receiptHtml}
      ${isReadyForBalance && split ? `<p><strong>Great news — your custom piece is finished!</strong> Please inspect the photo online and pay the remaining <strong>40% balance (${formatPKR(split.balanceAmount)})</strong> so we can deliver your order right away.</p>` : ""}
      ${req.proofImage ? `<p><strong>Digital Workshop Proof Ready:</strong> Open the link below to inspect your digital proof.</p>` : ""}
      ${req.readyImage ? `<p><strong>Finished Piece Photo Uploaded:</strong> View your completed custom metalwork online.</p>` : ""}
      ${plainNotes ? `<p><strong>Workshop Note:</strong><br/>${esc(plainNotes).replace(/\n/g, "<br/>")}</p>` : ""}
      ${ctaButton(trackLink, ctaLabel)}
      <p style="font-size:13px;color:#57534e">You can view, print, or save your Official Metal Canvas Receipt and pay securely online anytime via the link above.</p>
    `,
  });
  await sendMail({
    to: req.email,
    subject: isReadyForBalance
      ? `Custom Design ${req.requestNo} Ready — 40% Balance Due · ${settings.storeName}`
      : receipt
      ? `Official Receipt & Quote (${req.requestNo}) — ${formatPKR(effectiveTotal)} · ${settings.storeName}`
      : `Custom Design ${req.requestNo}: ${customStatusLabel(req.status)} · ${settings.storeName}`,
    html,
    text: `Official Receipt & Update on ${req.requestNo}: ${customStatusLabel(req.status)}${split ? ` — Total ${formatPKR(split.total)} (60% Advance: ${formatPKR(split.advanceAmount)}, 40% Ready Balance: ${formatPKR(split.balanceAmount)})` : ""}. View receipt & pay online: ${trackLink}`,
  });
}

export async function sendCustomPaidEmail(req, settings, { stage = "ADVANCE" } = {}) {
  const trackLink = `${siteUrl()}/track?orderNo=${encodeURIComponent(req.requestNo)}`;
  const split = computeCustomPaymentSplit(req.quotedPrice || req.paidAmount || 0);
  const isBalance = stage === "BALANCE";
  const stageName = isBalance ? "40% Final Balance" : "60% Mandatory Advance";
  const stageAmount = isBalance ? split.balanceAmount : split.advanceAmount;
  const method = isBalance ? req.balancePaymentMethod || req.paymentMethod : req.advancePaymentMethod || req.paymentMethod;
  const ref = isBalance ? req.balancePaymentRef || req.paymentRef : req.advancePaymentRef || req.paymentRef;
  const cardText = method === "CARD" && req.cardLast4 ? ` (${esc(req.cardBrand || "Card")} •••• ${esc(req.cardLast4)})` : "";

  await sendMail({
    to: req.email,
    subject: `Custom Design ${req.requestNo} — ${stageName} Recorded · ${settings.storeName}`,
    html: emailLayout({
      title: `Custom Order ${esc(req.requestNo)} · ${stageName}`,
      settings,
      bodyHtml: `
        <p>Shukriya, ${esc(req.name)}! Your <strong>${stageName} (${formatPKR(stageAmount)})</strong> for <strong>${esc(req.itemType)}</strong> has been recorded.</p>
        <p><strong>Payment:</strong> ${esc(paymentLabel(method))}${cardText} — <strong>${esc(customPaymentStatusLabel(req.paymentStatus))}</strong>${ref ? ` (Ref: ${esc(ref)})` : ""}</p>
        ${
          !isBalance
            ? `<p>Total Quote: <strong>${formatPKR(split.total)}</strong> · Remaining <strong>40% Balance (${formatPKR(split.balanceAmount)})</strong> will be payable once your custom piece is ready for dispatch.</p>`
            : `<p>Total Quote: <strong>${formatPKR(split.total)}</strong> — Once verified/paid, your custom order will be dispatched with live courier tracking.</p>`
        }
        ${ctaButton(trackLink, "Track Production Progress")}
      `,
    }),
    text: `Custom design ${req.requestNo} ${stageName} (${formatPKR(stageAmount)}) via ${paymentLabel(method)} (${customPaymentStatusLabel(req.paymentStatus)}). Track: ${trackLink}`,
  });

  if (settings.email && settings.email.toLowerCase() !== req.email.toLowerCase()) {
    await sendMail({
      to: settings.email,
      subject: `Custom ${stageName} (${customPaymentStatusLabel(req.paymentStatus)}): ${req.requestNo} — ${formatPKR(stageAmount)}`,
      html: emailLayout({
        title: `Custom Design ${esc(req.requestNo)} · ${stageName}`,
        settings,
        bodyHtml: `
          <p><strong>${esc(req.name)}</strong> submitted <strong>${stageName} (${formatPKR(stageAmount)})</strong> out of ${formatPKR(split.total)} via <strong>${esc(paymentLabel(method))}</strong>${cardText} (${esc(customPaymentStatusLabel(req.paymentStatus))}).</p>
          ${ref ? `<p><strong>Payment Ref / TID:</strong> ${esc(ref)}</p>` : ""}
          ${ctaButton(`${siteUrl()}/admin/custom-orders`, isBalance ? "Verify 40% & Dispatch in Admin" : "Verify 60% & Start Production")}
        `,
      }),
      text: `${req.name} submitted ${stageName} (${formatPKR(stageAmount)}) for ${req.requestNo} via ${paymentLabel(method)}.`,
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
