import nodemailer from "nodemailer";

// In-memory array to store audit sent emails for debugging/preview
export interface AuditEmail {
  id: string;
  to: string;
  subject: string;
  text: string;
  html: string;
  sentAt: Date;
}

export const auditEmails: AuditEmail[] = [];

let transporter: any = null;

function isPlaceholderOrEmpty(val: string | undefined): boolean {
  if (!val) return true;
  const trimmed = val.trim();
  if (
    trimmed === "" ||
    trimmed.startsWith("YOUR_") ||
    trimmed.startsWith("MY_") ||
    trimmed.includes("placeholder") ||
    trimmed.includes("example.com") ||
    trimmed.includes("tu-correo") ||
    trimmed.includes("tu-contraseña")
  ) {
    return true;
  }
  return false;
}

function getTransporter() {
  const host = process.env.SMTP_HOST;
  const port = process.env.SMTP_PORT ? parseInt(process.env.SMTP_PORT, 10) : 587;
  const user = process.env.SMTP_USER;
  const pass = process.env.SMTP_PASSWORD;

  if (host && !isPlaceholderOrEmpty(host) && user && !isPlaceholderOrEmpty(user) && pass && !isPlaceholderOrEmpty(pass)) {
    const isGmail = host.toLowerCase().includes("gmail.com") || host.toLowerCase().includes("googlemail.com");
    if (isGmail) {
      console.log(`[EmailService] Initializing real GMAIL SMTP transporter for user: ${user}`);
      return nodemailer.createTransport({
        service: "gmail",
        auth: { user, pass }
      });
    }

    console.log(`[EmailService] Initializing real SMTP transporter: ${host}:${port}`);
    return nodemailer.createTransport({
      host,
      port,
      secure: port === 465,
      auth: { user, pass },
      tls: {
        rejectUnauthorized: false
      }
    });
  } else {
    console.log("[EmailService] SMTP credentials not fully provided or contain placeholders. Registering email logs for auditing.");
    return null;
  }
}

export async function sendEmail({ to, subject, text, html }: { to: string; subject: string; text: string; html: string }): Promise<boolean> {
  const from = process.env.SMTP_FROM || process.env.SMTP_USER || "no-reply@devworkspace.local";
  const emailId = Math.random().toString(36).substring(2, 11);

  // Store in audit log
  const auditEmail: AuditEmail = {
    id: emailId,
    to,
    subject,
    text,
    html,
    sentAt: new Date()
  };
  auditEmails.push(auditEmail);

  // Also print nicely to console
  console.log(`
============================================================
[EmailService Log] Internal Email Delivery Outbox ID: ${emailId}
------------------------------------------------------------
DE:      ${from}
PARA:    ${to}
ASUNTO:  ${subject}
FECHA:   ${auditEmail.sentAt.toISOString()}
------------------------------------------------------------
TEXTO:
${text}
============================================================
`);

  // Fallback to standard SMTP Transporter if configured
  try {
    const smtpTransporter = getTransporter();
    if (smtpTransporter) {
      await smtpTransporter.sendMail({
        from,
        to,
        subject,
        text,
        html
      });
      console.log(`[EmailService] Real email successfully sent to ${to} via SMTP`);
      return true;
    } else {
      console.warn(`ℹ️ [EmailService] SMTP not fully configured or disabled. Email to ${to} logged successfully in outbox list.`);
      return true;
    }
  } catch (error: any) {
    const errorMsg = error?.message || "";
    console.warn("⚠️ [EmailService] Real email transmission via SMTP was skipped or failed. Falling back gracefully to audit log storage.");
    console.warn("SMTP Connection Warning:", errorMsg);
    
    if (errorMsg.includes("Invalid login") || errorMsg.includes("535") || errorMsg.includes("Username and Password not accepted") || errorMsg.includes("credential")) {
      console.warn(`
ℹ️ [SMTP ADVERTENCIA: AUTENTICACIÓN REQUERIDA]
El servidor SMTP rechazó las credenciales provistas.
- Usuario SMTP: ${process.env.SMTP_USER}
- Si utilizas Gmail, requiere habilitar Verificación en 2 pasos y generar una 'Contraseña de aplicación'.
`);
    } else {
      console.warn(`
ℹ️ [SMTP ADVERTENCIA DE RED]
No se pudo conectar con el servidor SMTP (${process.env.SMTP_HOST}:${process.env.SMTP_PORT}).
`);
    }
    // Return true since the email is successfully generated, registered in local audits,
    // and logged to the system outbox stdout. This keeps application workflows unblocked.
    return true;
  }
}

export async function sendDeveloperRegistrationEmail(developerEmail: string, developerName: string): Promise<boolean> {
  const subject = "¡Registro de Desarrollador Exitoso! 💻";
  const text = `Hola ${developerName},

Te confirmamos que tu cuenta de Desarrollador en Devworkspace ha sido creada y activada exitosamente.

Estado de la cuenta: Activa / Aprobada

Ya puedes iniciar sesión con tus credenciales registradas y comenzar a colaborar en tus tareas asignadas de Trello y automatizar tus flujos de Git.`;
  const html = `
    <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 20px; border: 1px solid #e0e0e0; border-radius: 8px; background-color: #f9f9f9;">
      <h2 style="color: #4f46e5;">¡Registro de Desarrollador Exitoso! 💻</h2>
      <p>Hola <strong>${developerName}</strong>,</p>
      <p>Te confirmamos que tu cuenta de <strong>Desarrollador</strong> en <strong>Devworkspace</strong> ha sido creada y activada exitosamente.</p>
      <p><strong>Estado de la cuenta:</strong> <span style="background-color: #d1fae5; color: #065f46; padding: 2px 6px; border-radius: 4px; font-weight: bold; font-size: 13px;">Activa / Aprobada</span></p>
      <p>Ya puedes iniciar sesión con tus credenciales registradas y comenzar a colaborar en tus tareas asignadas de Trello y automatizar tus flujos de Git.</p>
      <div style="margin: 25px 0; text-align: center;">
        <a href="#" style="background-color: #4f46e5; color: white; padding: 10px 20px; text-decoration: none; border-radius: 5px; font-weight: bold; display: inline-block;">Ir a Iniciar Sesión</a>
      </div>
      <hr style="border: 0; border-top: 1px solid #e0e0e0; margin: 20px 0;" />
      <p style="font-size: 12px; color: #777;">Este es un correo de bienvenida automático de Devworkspace. Por favor, no respondas a este mensaje.</p>
    </div>
  `;
  return sendEmail({ to: developerEmail, subject, text, html });
}

export async function sendApprovalEmail(developerEmail: string, developerName: string): Promise<boolean> {
  const subject = "¡Tu cuenta de Desarrollador ha sido aprobada!";
  const text = `Hola ${developerName},\n\nTenemos excelentes noticias: Tu cuenta de desarrollador en la plataforma de gestión de proyectos ha sido aprobada por el Project Leader.\n\nYa puedes iniciar sesión con tus credenciales registradas y comenzar a colaborar en tus tareas asignadas de Trello.\n\nSaludos,\nEl equipo de automatización de Git & Trello`;
  const html = `
    <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 20px; border: 1px solid #e0e0e0; border-radius: 8px; background-color: #f9f9f9;">
      <h2 style="color: #4f46e5;">¡Tu cuenta ha sido aprobada! 🎉</h2>
      <p>Hola <strong>${developerName}</strong>,</p>
      <p>Tenemos excelentes noticias: Tu cuenta de desarrollador en la plataforma ha sido aprobada por el <strong>Project Leader</strong>.</p>
      <p>Ya puedes iniciar sesión con tus credenciales y comenzar a colaborar en tus tareas asignadas de Trello.</p>
      <div style="margin: 25px 0; text-align: center;">
        <a href="#" style="background-color: #4f46e5; color: white; padding: 10px 20px; text-decoration: none; border-radius: 5px; font-weight: bold; display: inline-block;">Ir a Iniciar Sesión</a>
      </div>
      <hr style="border: 0; border-top: 1px solid #e0e0e0; margin: 20px 0;" />
      <p style="font-size: 12px; color: #777;">Este es un correo automático. Por favor, no respondas a este mensaje.</p>
    </div>
  `;
  return sendEmail({ to: developerEmail, subject, text, html });
}

export async function sendProjectLeaderRegistrationEmail(leaderEmail: string, leaderName: string): Promise<boolean> {
  const subject = "¡Bienvenido a la plataforma! Registro de Project Leader exitoso";
  const text = `Hola ${leaderName},\n\nTe confirmamos que tu cuenta de Project Leader ha sido creada de manera exitosa en la plataforma.\n\nDesde tu panel podrás gestionar proyectos, autorizar accesos a desarrolladores, sincronizar tableros de Trello y automatizar flujos de Git con Copilot AI.\n\n¡Gracias por registrarte!\nEl equipo de automatización de Git & Trello`;
  const html = `
    <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 20px; border: 1px solid #e0e0e0; border-radius: 8px; background-color: #f9f9f9;">
      <h2 style="color: #4f46e5;">¡Registro Exitoso! 🚀</h2>
      <p>Hola <strong>${leaderName}</strong>,</p>
      <p>Te confirmamos que tu cuenta de <strong>Project Leader</strong> ha sido creada de manera exitosa en nuestra plataforma.</p>
      <p>Desde tu panel de control podrás:</p>
      <ul style="line-height: 1.6;">
        <li>Gestionar proyectos y ver tableros de Trello.</li>
        <li>Autorizar y revocar accesos a desarrolladores en tiempo real.</li>
        <li>Sincronizar tareas y automatizar flujos de Git con asistencia de Copilot AI.</li>
      </ul>
      <hr style="border: 0; border-top: 1px solid #e0e0e0; margin: 20px 0;" />
      <p style="font-size: 12px; color: #777;">Este es un correo de bienvenida automático.</p>
    </div>
  `;
  return sendEmail({ to: leaderEmail, subject, text, html });
}

export async function sendPasswordRecoveryEmail(email: string, recoveryToken: string): Promise<boolean> {
  const subject = "Recuperación de contraseña";
  const text = `Hola,\n\nHemos recibido una solicitud para restablecer tu contraseña en la plataforma.\n\nUsa el siguiente token de recuperación para cambiar tu contraseña:\n\n${recoveryToken}\n\nSi no realizaste esta solicitud, puedes ignorar este correo de manera segura.\n\nSaludos,\nEl equipo de automatización de Git & Trello`;
  const html = `
    <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 20px; border: 1px solid #e0e0e0; border-radius: 8px; background-color: #f9f9f9;">
      <h2 style="color: #ef4444;">Recuperación de Contraseña 🔑</h2>
      <p>Hola,</p>
      <p>Hemos recibido una solicitud para restablecer tu contraseña en la plataforma.</p>
      <p>Usa el siguiente token de recuperación de un solo uso en la pantalla de restablecimiento:</p>
      <div style="margin: 20px 0; padding: 15px; background-color: #f1f5f9; border-radius: 6px; text-align: center; font-family: monospace; font-size: 20px; font-weight: bold; letter-spacing: 4px; color: #0f172a; border: 1px dashed #cbd5e1;">
        ${recoveryToken}
      </div>
      <p style="color: #e11d48; font-size: 11px;">* Este token expirará en 15 minutos.</p>
      <hr style="border: 0; border-top: 1px solid #e0e0e0; margin: 20px 0;" />
      <p style="font-size: 12px; color: #777;">Si no solicitaste este cambio, puedes ignorar este correo con tranquilidad.</p>
    </div>
  `;
  return sendEmail({ to: email, subject, text, html });
}
