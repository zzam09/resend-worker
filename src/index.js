import { Resend } from "resend";
import { createClient } from "@libsql/client/web";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type",
};

function replaceFields(content, fields) {
  return content.replace(/\{\{\s*([a-zA-Z0-9_-]+)\s*\}\}/g, (_, key) => fields[key] ?? "");
}

function markdownToHtml(md) {
  return md
    .replace(/\*\*(.*?)\*\*/g, "<strong>$1</strong>")
    .replace(/\*(.*?)\*/g, "<em>$1</em>")
    .replace(/\n/g, "<br>");
}

function buildEmailHtml({ companyName, logoUrl, companyAddress, sendingDomain, message }) {
  const year = new Date().getFullYear();
  return `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
</head>
<body style="background:#131313;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,'Helvetica Neue',Arial,sans-serif;margin:0;padding:0">
  <div style="max-width:640px;margin:0 auto;padding:48px 32px">
    ${logoUrl ? `<div style="margin-bottom:40px"><img src="${logoUrl}" height="48" alt="${companyName ?? ""}" style="display:block;max-width:200px;object-fit:contain" /></div>` : ""}
    <div style="color:#b3b3b3;font-size:16px;line-height:1.6;margin:0 0 32px 0">${markdownToHtml(message)}</div>
    <hr style="border:none;border-top:1px solid #2a2a2a;margin:40px 0 24px 0" />
    <div>
      ${companyName ? `<p style="color:#555555;font-size:11px;margin:0 0 4px 0"><strong>${companyName}</strong></p>` : ""}
      ${companyAddress ? `<p style="color:#555555;font-size:11px;margin:0 0 4px 0">${companyAddress}</p>` : ""}
      <p style="color:#555555;font-size:11px;margin:0 0 4px 0">&copy; ${year}${companyName ? ` ${companyName}` : ""}. All rights reserved.</p>
      ${sendingDomain ? `<p style="color:#555555;font-size:11px;margin:0 0 4px 0">You are receiving this email because you signed up at ${sendingDomain}.</p>` : ""}
    </div>
  </div>
</body>
</html>`;
}

async function getConfig(db) {
  try {
    const result = await db.execute({
      sql: "SELECT value FROM app_state WHERE key = 'email-config-v1'",
      args: [],
    });
    if (result.rows.length === 0) return {};
    return JSON.parse(String(result.rows[0].value));
  } catch {
    return {};
  }
}

function buildFrom(config) {
  if (config.companyName && config.sendingDomain) {
    return `${config.companyName} <${config.sendingDomain}>`;
  }
  if (config.sendingDomain) return config.sendingDomain;
  return "onboarding@resend.dev";
}

export default {
  async fetch(request, env) {
    if (request.method === "OPTIONS") {
      return new Response(null, { headers: corsHeaders });
    }

    const url = new URL(request.url);

    // ─── Direct send ─────────────────────────────────────────
    if (url.pathname === "/send" && request.method === "POST") {
      const { from, to, subject, html } = await request.json();
      const resend = new Resend(env.RESEND_API_KEY);

      const { data, error } = await resend.emails.send({
        from,
        to: Array.isArray(to) ? to : [to],
        subject,
        html,
      });

      if (error) {
        return new Response(JSON.stringify({ error }), {
          status: 400,
          headers: { "Content-Type": "application/json", ...corsHeaders },
        });
      }

      return new Response(JSON.stringify({ success: true, data }), {
        status: 200,
        headers: { "Content-Type": "application/json", ...corsHeaders },
      });
    }

    // ─── Template send ────────────────────────────────────────
    if (url.pathname === "/send-template" && request.method === "POST") {
      const { templateId, to, fields = {}, subject } = await request.json();

      if (!templateId || !to) {
        return new Response(JSON.stringify({ error: "templateId and to are required" }), {
          status: 400,
          headers: { "Content-Type": "application/json", ...corsHeaders },
        });
      }

      const db = createClient({
        url: env.TURSO_DATABASE_URL,
        authToken: env.TURSO_AUTH_TOKEN,
      });

      // Fetch template + config in parallel
      const [templateResult, config] = await Promise.all([
        db.execute({
          sql: "SELECT * FROM templates WHERE id = ?",
          args: [templateId],
        }),
        getConfig(db),
      ]);

      if (templateResult.rows.length === 0) {
        return new Response(JSON.stringify({ error: "Template not found" }), {
          status: 404,
          headers: { "Content-Type": "application/json", ...corsHeaders },
        });
      }

      const template = templateResult.rows[0];
      const resolvedMessage = replaceFields(String(template.content), fields);

      const html = buildEmailHtml({
        companyName: config.companyName ?? "",
        logoUrl: config.logoUrl ?? "",
        companyAddress: config.companyAddress ?? "",
        sendingDomain: config.sendingDomain ?? "",
        message: resolvedMessage,
      });

      const resend = new Resend(env.RESEND_API_KEY);
      const { data, error } = await resend.emails.send({
        from: buildFrom(config),
        to: Array.isArray(to) ? to : [to],
        subject: subject || String(template.name),
        html,
      });

      if (error) {
        return new Response(JSON.stringify({ error }), {
          status: 400,
          headers: { "Content-Type": "application/json", ...corsHeaders },
        });
      }

      return new Response(JSON.stringify({ success: true, data }), {
        status: 200,
        headers: { "Content-Type": "application/json", ...corsHeaders },
      });
    }

    return new Response("Worker ready.", { status: 200, headers: corsHeaders });
  },
};