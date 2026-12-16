import "server-only";
import nodemailer from "nodemailer";
import {
  computeCustomPaymentSplit,
  customPaymentStatusLabel,
  customStatusLabel,
  formatPKR,
} from "./store";
import { splitAdminNotesAndReceipt } from "./custom-receipt";
import {
  customReceiptPdfFilename,
  generateCustomReceiptPdf,
  generateOrderInvoicePdf,
  orderInvoicePdfFilename,
} from "./receipt-pdf";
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
    <div style="font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;width:100%;max-width:600px;box-sizing:border-box;margin:0 auto;background:#faf8f5;border:1px solid #e7e1d8;border-radius:12px;overflow:hidden;color:#1c1917">
      <div style="background:#1c1917;color:#f5f0e8;padding:18px 20px">
        <div style="font-size:12px;letter-spacing:0.14em;text-transform:uppercase;color:#d4a853">${brand}</div>
        <h2 style="margin:6px 0 0;font-size:19px;line-height:1.3;font-weight:600;color:#ffffff;word-break:break-word">${title}</h2>
      </div>
      <div style="padding:20px;line-height:1.6;font-size:15px;word-break:break-word">
        ${bodyHtml}
      </div>
      <div style="padding:14px 20px;background:#f3efe9;border-top:1px solid #e7e1d8;font-size:12px;color:#57534e;word-break:break-word">
        <strong>${brand}</strong> · ${city} · <a href="${url}/track" style="color:#9a6b24">Track Order</a> · <a href="${url}/account" style="color:#9a6b24">My Account</a> · <a href="mailto:${email}" style="color:#9a6b24">${email}</a>
      </div>
    </div>
  `;
}

function ctaButton(href, label) {
  return `<p style="margin:18px 0"><a href="${href}" style="display:inline-block;padding:11px 22px;background:#b8893a;color:#ffffff;text-decoration:none;border-radius:8px;font-weight:600">${esc(label)}</a></p>`;
}

function pdfAttachmentNotice(filename, description) {
  return `
    <div style="margin:16px 0;padding:14px 16px;background:#ffffff;border:1.5px solid #c9a66b;border-radius:10px;box-sizing:border-box">
      <div style="font-size:11px;letter-spacing:0.14em;text-transform:uppercase;color:#9a6b24;font-weight:700">Official PDF Document Attached</div>
      <div style="font-size:14px;font-weight:700;color:#1c1917;margin-top:4px;word-break:break-all">${esc(filename)}</div>
      <div style="font-size:13px;color:#57534e;margin-top:4px">${esc(description)}</div>
    </div>
  `;
}

function makePdfAttachment(filename, buffer) {
  return {
    filename,
    content: buffer,
    contentType: "application/pdf",
  };
}

async function sendMail({ to, subject, html, text, from, replyTo, attachments = [] }) {
  const cfg = resolveSmtpConfig(process.env);
  const transport = getTransport();
  if (!transport) {
    if (process.env.NODE_ENV !== "test") {
      const attNames = attachments.length > 0 ? `\nAttachments: ${attachments.map((a) => a.filename).join(", ")}` : "";
      console.log(`[Email preview — configure SMTP_* env vars to send live]\nTo: ${to}\nSubject: ${subject}${attNames}\n${text}`);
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
      ...(attachments.length > 0 ? { attachments } : {}),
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
  const pdfFilename = orderInvoicePdfFilename(order);
  const pdfBuffer = generateOrderInvoicePdf({ order, settings, generatedAt: new Date() });
  const pdfAttachments = [makePdfAttachment(pdfFilename, pdfBuffer)];

  const html = emailLayout({
    title: `Order ${esc(order.orderNo)} Confirmed`,
    settings,
    bodyHtml: `
      <p>Assalam-o-Alaikum ${esc(order.name)},</p>
      <p>Shukriya for shopping with <strong>${esc(settings.storeName)}</strong>! Your order <strong>${esc(order.orderNo)}</strong> has been received (Status: <strong>${esc(order.status)}</strong>).</p>
      ${pdfAttachmentNotice(pdfFilename, "Please open or download the attached official Metal Canvas PDF invoice for complete item, delivery, and payment details.")}
      ${ctaButton(orderLink, "Track Order Online")}
    `,
  });

  const text = `Assalam-o-Alaikum ${order.name}, your Metal Canvas order ${order.orderNo} is received. Your complete official invoice is attached as ${pdfFilename}. Track online: ${orderLink}`;

  await sendMail({
    to: order.email,
    subject: `Order ${order.status === "CONFIRMED" ? "Confirmed" : "Received"}: ${order.orderNo} (PDF Invoice Attached) · ${settings.storeName}`,
    html,
    text,
    attachments: pdfAttachments,
  });

  if (settings.email && settings.email.toLowerCase() !== order.email.toLowerCase()) {
    await sendMail({
      to: settings.email,
      subject: `New Order ${order.orderNo} (PDF Invoice Attached) — ${order.name}`,
      html: emailLayout({
        title: `New Order ${esc(order.orderNo)}`,
        settings,
        bodyHtml: `
          <p>A new store order <strong>${esc(order.orderNo)}</strong> has been placed by <strong>${esc(order.name)}</strong> (${esc(order.city)}).</p>
          ${pdfAttachmentNotice(pdfFilename, "The complete official Metal Canvas order invoice PDF with customer, items, and payment details is attached to this email.")}
          ${ctaButton(`${siteUrl()}/admin/orders`, "Manage in Admin Orders")}
        `,
      }),
      text: `New order ${order.orderNo} from ${order.name}. Complete invoice PDF attached (${pdfFilename}). Manage at ${siteUrl()}/admin/orders`,
      attachments: pdfAttachments,
    });
  }
}

export async function sendOrderStatusEmail(order, settings) {
  const pdfFilename = orderInvoicePdfFilename(order);
  const pdfBuffer = generateOrderInvoicePdf({ order, settings, generatedAt: new Date() });
  const pdfAttachments = [makePdfAttachment(pdfFilename, pdfBuffer)];

  const html = emailLayout({
    title: `Order ${esc(order.orderNo)} Update: ${esc(order.status)}`,
    settings,
    bodyHtml: `
      <p>Assalam-o-Alaikum ${esc(order.name)},</p>
      <p>Your order <strong>${esc(order.orderNo)}</strong> status has been updated to <strong>${esc(order.status)}</strong>.</p>
      ${pdfAttachmentNotice(pdfFilename, "Your updated official Metal Canvas invoice PDF (including latest status and dispatch details) is attached to this email.")}
      ${ctaButton(`${siteUrl()}/track?orderNo=${encodeURIComponent(order.orderNo)}`, "Track Your Order Online")}
    `,
  });

  await sendMail({
    to: order.email,
    subject: `Order ${order.orderNo} is now ${order.status} (PDF Attached) · ${settings.storeName}`,
    html,
    text: `Order ${order.orderNo} status updated to ${order.status}. Updated official invoice PDF attached (${pdfFilename}). Track online: ${siteUrl()}/track?orderNo=${encodeURIComponent(order.orderNo)}`,
    attachments: pdfAttachments,
  });
}

export async function sendOrderCancelledEmail(order, byCustomer, settings) {
  const who = byCustomer ? "at your request" : "by our store team";
  const pdfFilename = orderInvoicePdfFilename(order);
  const pdfBuffer = generateOrderInvoicePdf({ order, settings, generatedAt: new Date() });
  const pdfAttachments = [makePdfAttachment(pdfFilename, pdfBuffer)];

  const html = emailLayout({
    title: `Order ${esc(order.orderNo)} Cancelled`,
    settings,
    bodyHtml: `
      <p>Assalam-o-Alaikum ${esc(order.name)},</p>
      <p>Your order <strong>${esc(order.orderNo)}</strong> has been cancelled ${who}.</p>
      ${pdfAttachmentNotice(pdfFilename, "The updated cancelled invoice PDF for your records is attached to this email.")}
      ${ctaButton(`${siteUrl()}/shop`, "Browse Storefront")}
    `,
  });
  await sendMail({
    to: order.email,
    subject: `Order ${order.orderNo} Cancelled (PDF Attached) · ${settings.storeName}`,
    html,
    text: `Order ${order.orderNo} has been cancelled. Updated PDF invoice attached (${pdfFilename}).`,
    attachments: pdfAttachments,
  });

  if (byCustomer && settings.email && settings.email.toLowerCase() !== order.email.toLowerCase()) {
    await sendMail({
      to: settings.email,
      subject: `Customer Cancelled Order ${order.orderNo} (PDF Attached)`,
      html: emailLayout({
        title: `Order ${esc(order.orderNo)} Cancelled by Customer`,
        settings,
        bodyHtml: `
          <p><strong>${esc(order.name)}</strong> cancelled pending order <strong>${esc(order.orderNo)}</strong> online. Inventory has been restored automatically.</p>
          ${pdfAttachmentNotice(pdfFilename, "The complete cancelled order PDF record is attached to this email.")}
          ${ctaButton(`${siteUrl()}/admin/orders`, "View Orders")}
        `,
      }),
      text: `Customer ${order.name} cancelled order ${order.orderNo}. PDF record attached (${pdfFilename}).`,
      attachments: pdfAttachments,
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
  const pdfFilename = customReceiptPdfFilename(req);
  const pdfBuffer = generateCustomReceiptPdf({ request: req, settings, generatedAt: new Date() });
  const pdfAttachments = [makePdfAttachment(pdfFilename, pdfBuffer)];

  const html = emailLayout({
    title: `Custom Design Request ${esc(req.requestNo)}`,
    settings,
    bodyHtml: `
      <p>Assalam-o-Alaikum ${esc(req.name)},</p>
      <p>Shukriya! We have received your custom design request <strong>${esc(req.requestNo)}</strong> for <strong>${esc(req.itemType)}</strong>. Our workshop will prepare your official itemized Metal Canvas receipt within 24 hours.</p>
      ${pdfAttachmentNotice(pdfFilename, "Please open or download the attached PDF for your complete submitted design brief, delivery city, and 60%/40% order policy.")}
      ${ctaButton(trackLink, "Track Live Stage Online")}
    `,
  });

  await sendMail({
    to: req.email,
    subject: `Custom Design Request ${req.requestNo} (PDF Attached) · ${settings.storeName}`,
    html,
    text: `Assalam-o-Alaikum ${req.name}, your custom design request ${req.requestNo} has been received. Complete order summary PDF attached (${pdfFilename}). Track live stage online: ${trackLink}`,
    attachments: pdfAttachments,
  });

  if (settings.email && settings.email.toLowerCase() !== req.email.toLowerCase()) {
    await sendMail({
      to: settings.email,
      subject: `New Custom Design Request ${req.requestNo} (PDF Attached) — ${req.name}`,
      html: emailLayout({
        title: `New Custom Brief ${esc(req.requestNo)}`,
        settings,
        bodyHtml: `
          <p>A new custom design order <strong>${esc(req.requestNo)}</strong> (${esc(req.itemType)}) has been submitted by <strong>${esc(req.name)}</strong> (${esc(req.city)}).</p>
          ${pdfAttachmentNotice(pdfFilename, "All customer details, design specifications, and reference link are included in the attached official PDF file.")}
          ${ctaButton(`${siteUrl()}/admin/custom-orders`, "Build Official Receipt in Admin")}
        `,
      }),
      text: `New custom design request ${req.requestNo} from ${req.name} (${req.city}). Complete brief PDF attached (${pdfFilename}). Open Admin: ${siteUrl()}/admin/custom-orders`,
      attachments: pdfAttachments,
    });
  }
}

export async function sendCustomQuoteEmail(req, settings) {
  const trackLink = `${siteUrl()}/track?orderNo=${encodeURIComponent(req.requestNo)}`;
  const { receipt } = splitAdminNotesAndReceipt(req.adminNotes);
  const split = req.quotedPrice > 0 ? computeCustomPaymentSplit(req.quotedPrice) : null;
  const isReadyForBalance = req.status === "READY_FOR_BALANCE" && req.paymentStatus === "ADVANCE_PAID";
  const ctaLabel =
    isReadyForBalance && split
      ? `Pay Remaining 40% Balance (${formatPKR(split.balanceAmount)})`
      : req.status === "QUOTED" && split
      ? `Pay 60% Advance Online (${formatPKR(split.advanceAmount)})`
      : "Track Custom Order Online";

  const pdfFilename = customReceiptPdfFilename(req);
  const pdfBuffer = generateCustomReceiptPdf({ request: req, settings, generatedAt: new Date() });
  const pdfAttachments = [makePdfAttachment(pdfFilename, pdfBuffer)];

  const docDesc = receipt
    ? "Your complete Metal Canvas Official Original Receipt (materials, machinery/electricity, service charges, city delivery cost, and 60%/40% payment schedule) is attached as a PDF file."
    : "Your complete updated Metal Canvas custom order summary, stage status, and payment schedule are attached as a PDF file.";

  const html = emailLayout({
    title: isReadyForBalance
      ? `Your Custom Piece ${esc(req.requestNo)} Is Ready!`
      : receipt
      ? `Metal Canvas Original Receipt · ${esc(req.requestNo)}`
      : `Stage Update · Custom Design ${esc(req.requestNo)}`,
    settings,
    bodyHtml: `
      <p>Assalam-o-Alaikum ${esc(req.name)},</p>
      <p>Your custom order <strong>${esc(req.requestNo)}</strong> (<strong>${esc(req.itemType)}</strong>) has been updated to <strong>${esc(customStatusLabel(req.status))}</strong> (${esc(customPaymentStatusLabel(req.paymentStatus))}).</p>
      ${pdfAttachmentNotice(pdfFilename, docDesc)}
      ${ctaButton(trackLink, ctaLabel)}
    `,
  });

  const hasCustomerEmail = Boolean(req.email && String(req.email).includes("@"));

  if (hasCustomerEmail) {
    await sendMail({
      to: req.email,
      subject: isReadyForBalance
        ? `Custom Design ${req.requestNo} Ready — Official PDF Receipt Attached · ${settings.storeName}`
        : receipt
        ? `Metal Canvas Original Receipt (${req.requestNo}) — PDF Attached · ${settings.storeName}`
        : `Custom Design ${req.requestNo}: ${customStatusLabel(req.status)} (PDF Attached) · ${settings.storeName}`,
      html,
      text: `Assalam-o-Alaikum ${req.name}, your custom order ${req.requestNo} is now "${customStatusLabel(req.status)}" (${customPaymentStatusLabel(req.paymentStatus)}). Please open the attached Official PDF (${pdfFilename}) for full receipt and breakdown details. Track & pay online: ${trackLink}`,
      attachments: pdfAttachments,
    });
  }

  // Also email the exact same Official PDF copy to Admin for records
  if (settings.email && (!hasCustomerEmail || settings.email.toLowerCase() !== req.email.toLowerCase())) {
    await sendMail({
      to: settings.email,
      subject: `Admin Copy · ${receipt ? "Original Receipt" : "Stage Update"} ${req.requestNo} (PDF Attached)`,
      html: emailLayout({
        title: `Admin Copy · ${esc(req.requestNo)}`,
        settings,
        bodyHtml: `
          <p>Official update sent to <strong>${esc(req.name)}</strong> for custom order <strong>${esc(req.requestNo)}</strong> — Stage: <strong>${esc(customStatusLabel(req.status))}</strong> (${esc(customPaymentStatusLabel(req.paymentStatus))}).</p>
          ${pdfAttachmentNotice(pdfFilename, "A copy of the exact official Metal Canvas PDF document sent to the customer is attached for your workshop records.")}
          ${ctaButton(`${siteUrl()}/admin/custom-orders`, "Manage in Admin Panel")}
        `,
      }),
      text: `Admin copy for custom order ${req.requestNo} (${customStatusLabel(req.status)}). Official PDF attached (${pdfFilename}).`,
      attachments: pdfAttachments,
    });
  }
}

export async function sendCustomPaidEmail(req, settings, { stage = "ADVANCE" } = {}) {
  const trackLink = `${siteUrl()}/track?orderNo=${encodeURIComponent(req.requestNo)}`;
  const isBalance = stage === "BALANCE";
  const stageName = isBalance ? "40% Final Balance" : "60% Mandatory Advance";

  const pdfFilename = customReceiptPdfFilename(req);
  const pdfBuffer = generateCustomReceiptPdf({ request: req, settings, generatedAt: new Date() });
  const pdfAttachments = [makePdfAttachment(pdfFilename, pdfBuffer)];

  const hasCustomerEmail = Boolean(req.email && String(req.email).includes("@"));

  if (hasCustomerEmail) {
    await sendMail({
      to: req.email,
      subject: `Custom Design ${req.requestNo} — ${stageName} Receipt (PDF Attached) · ${settings.storeName}`,
      html: emailLayout({
        title: `Payment Recorded · ${esc(req.requestNo)}`,
        settings,
        bodyHtml: `
          <p>Assalam-o-Alaikum ${esc(req.name)},</p>
          <p>Shukriya! Your <strong>${stageName}</strong> payment for custom order <strong>${esc(req.requestNo)}</strong> has been recorded (${esc(customPaymentStatusLabel(req.paymentStatus))}).</p>
          ${pdfAttachmentNotice(pdfFilename, "Your updated Metal Canvas Official Original Receipt PDF with payment reference and remaining balance is attached to this email.")}
          ${ctaButton(trackLink, "Track Live Workshop Progress")}
        `,
      }),
      text: `Shukriya ${req.name}, your ${stageName} payment for ${req.requestNo} has been recorded. Complete updated Official Receipt PDF attached (${pdfFilename}). Track online: ${trackLink}`,
      attachments: pdfAttachments,
    });
  }

  if (settings.email && (!hasCustomerEmail || settings.email.toLowerCase() !== req.email.toLowerCase())) {
    await sendMail({
      to: settings.email,
      subject: `Custom ${stageName} Received · ${req.requestNo} (PDF Attached)`,
      html: emailLayout({
        title: `Custom Payment · ${esc(req.requestNo)}`,
        settings,
        bodyHtml: `
          <p><strong>${esc(req.name)}</strong> submitted the <strong>${stageName}</strong> for custom order <strong>${esc(req.requestNo)}</strong> (${esc(customPaymentStatusLabel(req.paymentStatus))}).</p>
          ${pdfAttachmentNotice(pdfFilename, "The updated Official Metal Canvas Receipt PDF containing the customer's payment reference and full cost breakdown is attached.")}
          ${ctaButton(`${siteUrl()}/admin/custom-orders`, isBalance ? "Verify 40% & Complete in Admin" : "Verify 60% & Start Production")}
        `,
      }),
      text: `${req.name} submitted ${stageName} for ${req.requestNo}. Complete updated receipt PDF attached (${pdfFilename}). Open Admin: ${siteUrl()}/admin/custom-orders`,
      attachments: pdfAttachments,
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
