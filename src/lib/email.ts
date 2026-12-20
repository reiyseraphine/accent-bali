import { escapeHtml, sendMail } from './mailer';

type ContactPayload = {
  name: string;
  email: string;
  phone?: string | null;
  subject: string;
  message: string;
};

/** Kirim notifikasi ke admin saat ada pesan baru dari formulir kontak. */
export async function sendContactNotification(data: ContactPayload) {
  const html = `
    <div style="font-family:system-ui,sans-serif;line-height:1.6;color:#14140F">
      <h2 style="margin:0 0 16px">Pesan baru dari website</h2>
      <table cellpadding="6" style="border-collapse:collapse">
        <tr><td><strong>Nama</strong></td><td>${escapeHtml(data.name)}</td></tr>
        <tr><td><strong>Email</strong></td><td>${escapeHtml(data.email)}</td></tr>
        <tr><td><strong>Telepon</strong></td><td>${escapeHtml(data.phone ?? '-')}</td></tr>
        <tr><td><strong>Subjek</strong></td><td>${escapeHtml(data.subject)}</td></tr>
      </table>
      <p style="margin-top:16px;white-space:pre-wrap">${escapeHtml(data.message)}</p>
    </div>`;

  await sendMail({
    to: import.meta.env.CONTACT_TO_EMAIL || 'admin@example.test',
    replyTo: data.email,
    subject: `[Accent Bali] ${data.subject}`,
    html,
  });
}
