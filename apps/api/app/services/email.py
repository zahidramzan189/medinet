"""Email delivery.

* Brevo HTTP API is used when BREVO_API_KEY is set. It sends over HTTPS (port 443), so it works on
  hosts that block SMTP ports, such as Render's free plan.
* Otherwise SMTP is used when SMTP_HOST is set (Gmail, Outlook, Mailtrap, ...). Port 465 uses implicit
  SSL, any other port uses STARTTLS (set SMTP_SECURITY=none for a plain local relay such as MailHog).
* Emails are sent **inline** by default so the API can tell the user the truth ("sent" vs "failed").
  The old behaviour queued them on Celery, which silently dropped every email when no worker was
  running — the UI said "sent" but nothing ever left the server. Set EMAIL_DELIVERY=celery only
  when a worker is actually running.
* Without any email service in development, the message is logged and the caller gets the link back
  so it can be shown on screen (never in production).
"""
from __future__ import annotations

import html
import logging
import os
import smtplib
import ssl
import threading
from dataclasses import dataclass
from email.message import EmailMessage
from email.utils import formataddr, make_msgid, parseaddr

import httpx

from app.core.config import settings

log = logging.getLogger("medinet.email")

BREVO_URL = "https://api.brevo.com/v3/smtp/email"


def _brevo_key() -> str | None:
    key = (os.getenv("BREVO_API_KEY") or "").strip()
    return key or None


@dataclass
class EmailResult:
    sent: bool
    error: str | None = None
    dev_link: str | None = None

    @property
    def notice(self) -> str:
        if self.sent:
            return "Email sent. Check your inbox (and the Spam / Promotions folders)."
        if self.dev_link:
            return "Email service is not configured, so no email was sent. Use the verification link shown below (development only)."
        return self.error or "The email could not be sent. Please try again later."


def is_configured() -> bool:
    return bool(_brevo_key() or (settings.SMTP_HOST and settings.SMTP_HOST.strip()))


def _from_header() -> str:
    """Gmail/Outlook reject or rewrite a From address that isn't the authenticated account."""
    name, addr = parseaddr(settings.SMTP_FROM or "")
    if settings.SMTP_USER and "@" in settings.SMTP_USER and (not addr or addr.endswith((".local", "example.com"))):
        addr = settings.SMTP_USER
    return formataddr((name or "MediNet", addr or "no-reply@medinet.local"))


def _html(subject: str, body: str, action: tuple[str, str] | None) -> str:
    paras = "".join(f"<p style='margin:0 0 14px'>{html.escape(p).replace(chr(10), '<br>')}</p>" for p in body.split("\n\n") if p.strip())
    button = ""
    if action:
        label, url = action
        button = (f"<p style='margin:24px 0'><a href='{html.escape(url)}' style='background:#0b5fff;color:#fff;padding:12px 22px;"
                  f"border-radius:10px;text-decoration:none;font-weight:600;display:inline-block'>{html.escape(label)}</a></p>"
                  f"<p style='font-size:12px;color:#64748b;word-break:break-all'>If the button doesn't work, open this link:<br>{html.escape(url)}</p>")
    return f"""<!doctype html><html><body style="margin:0;background:#f1f5f9;font-family:Segoe UI,Roboto,Arial,sans-serif;color:#0f172a">
<table width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:32px 12px">
<table width="560" cellpadding="0" cellspacing="0" style="max-width:560px;background:#fff;border-radius:16px;overflow:hidden;border:1px solid #e2e8f0">
<tr><td style="background:#0b1b3a;padding:20px 28px;color:#fff;font-size:20px;font-weight:700">Medi<span style="color:#38bdf8">Net</span></td></tr>
<tr><td style="padding:28px"><h1 style="font-size:20px;margin:0 0 16px">{html.escape(subject)}</h1>{paras}{button}</td></tr>
<tr><td style="padding:16px 28px;background:#f8fafc;font-size:12px;color:#94a3b8">You received this because of activity on your MediNet account. If this wasn't you, ignore this email.</td></tr>
</table></td></tr></table></body></html>"""


def _brevo_send(to: str, subject: str, text_body: str, html_body: str) -> EmailResult:
    """Send through Brevo's HTTPS API. Returns the real outcome."""
    name, addr = parseaddr(settings.SMTP_FROM or "")
    if not addr or addr.endswith((".local", "example.com")):
        log.error("SMTP_FROM must be a sender verified in Brevo, got %r", settings.SMTP_FROM)
        return EmailResult(False, "Email sender is not set up. Please contact support.")
    payload: dict = {
        "sender": {"name": name or "MediNet", "email": addr},
        "to": [{"email": to}],
        "subject": subject,
        "htmlContent": html_body,
        "textContent": text_body,
    }
    support = (settings.SUPPORT_EMAIL or "").strip()
    if support and "@" in support and not support.endswith((".local", "example.com")):
        payload["replyTo"] = {"email": support}
    try:
        r = httpx.post(
            BREVO_URL,
            json=payload,
            headers={"api-key": _brevo_key() or "", "accept": "application/json", "content-type": "application/json"},
            timeout=settings.SMTP_TIMEOUT,
        )
    except Exception:  # noqa: BLE001
        log.exception("Could not reach Brevo to send email to %s", to)
        return EmailResult(False, "Could not reach the email service. Please try again later.")
    if r.status_code in (200, 201, 202):
        log.info("Email sent via Brevo to %s: %s", to, subject)
        return EmailResult(True)
    log.error("Brevo rejected email to %s (HTTP %s): %s", to, r.status_code, r.text[:500])
    if r.status_code == 401:
        return EmailResult(False, "The email service rejected the API key. Check BREVO_API_KEY.")
    return EmailResult(False, "The email could not be sent because of an email service error.")


def _smtp_send(msg: EmailMessage) -> None:
    host, port = settings.SMTP_HOST.strip(), int(settings.SMTP_PORT)
    mode = (settings.SMTP_SECURITY or "auto").lower()
    if mode == "auto":
        mode = "ssl" if port == 465 else "starttls"
    ctx = ssl.create_default_context()
    if mode == "ssl":
        server: smtplib.SMTP = smtplib.SMTP_SSL(host, port, timeout=settings.SMTP_TIMEOUT, context=ctx)
    else:
        server = smtplib.SMTP(host, port, timeout=settings.SMTP_TIMEOUT)
    with server as s:
        s.ehlo()
        if mode == "starttls":
            s.starttls(context=ctx)
            s.ehlo()
        if settings.SMTP_USER:
            # Gmail app passwords are shown with spaces ("abcd efgh ijkl mnop"); spaces are not part of it.
            s.login(settings.SMTP_USER.strip(), (settings.SMTP_PASSWORD or "").replace(" ", ""))
        s.send_message(msg)


def _friendly_error(exc: Exception) -> str:
    if isinstance(exc, smtplib.SMTPAuthenticationError):
        return ("The mail server rejected the login. For Gmail you must turn on 2-Step Verification and use a 16-character "
                "App Password (not your normal Gmail password).")
    if isinstance(exc, smtplib.SMTPRecipientsRefused):
        return "The mail server refused this recipient address."
    if isinstance(exc, smtplib.SMTPSenderRefused):
        return "The mail server refused the sender address. Set SMTP_FROM to the same address as SMTP_USER."
    if isinstance(exc, (TimeoutError, ConnectionError, OSError)):
        return f"Could not connect to the mail server {settings.SMTP_HOST}:{settings.SMTP_PORT}. Check SMTP_HOST / SMTP_PORT and your internet connection."
    return "The email could not be sent because of a mail server error."


def send_email(to: str, subject: str, body: str, action: tuple[str, str] | None = None) -> EmailResult:
    """Send now and report the real outcome. `action` = (button label, url)."""
    text_body = body + (f"\n\n{action[0]}: {action[1]}" if action else "")
    if not is_configured():
        if settings.is_production:
            log.error("Email not configured — email to %s not sent: %s", to, subject)
            return EmailResult(False, "Email service is not configured. Please contact support.")
        log.warning("\n%s\n[DEV EMAIL — email not configured]\nTo: %s\nSubject: %s\n\n%s\n%s", "=" * 70, to, subject, text_body, "=" * 70)
        return EmailResult(False, "Email service is not configured (BREVO_API_KEY / SMTP_HOST is empty).", action[1] if action else None)

    # Brevo HTTP API first — works on Render free plan where SMTP ports are blocked.
    if _brevo_key():
        return _brevo_send(to, subject, text_body, _html(subject, body, action))

    msg = EmailMessage()
    msg["From"], msg["To"], msg["Subject"] = _from_header(), to, subject
    msg["Message-ID"] = make_msgid(domain=(parseaddr(_from_header())[1].split("@")[-1] or "medinet.local"))
    if settings.SUPPORT_EMAIL:
        msg["Reply-To"] = settings.SUPPORT_EMAIL
    msg.set_content(text_body)
    msg.add_alternative(_html(subject, body, action), subtype="html")
    try:
        _smtp_send(msg)
        log.info("Email sent to %s: %s", to, subject)
        return EmailResult(True)
    except Exception as exc:  # noqa: BLE001 - every SMTP failure must be reported, not raised
        log.exception("Failed to send email to %s via %s:%s", to, settings.SMTP_HOST, settings.SMTP_PORT)
        return EmailResult(False, _friendly_error(exc))


def queue_email(to: str, subject: str, body: str, action: tuple[str, str] | None = None) -> None:
    """Fire-and-forget (used for notifications where nobody is waiting on the result)."""
    if settings.EMAIL_DELIVERY == "celery" and settings.ENVIRONMENT != "test":
        try:
            from app.workers.tasks import send_email_task

            send_email_task.apply_async((to, subject, body, list(action) if action else None), retry=False)
            return
        except Exception:
            log.warning("Celery unavailable — sending email inline")
    if settings.ENVIRONMENT == "test":
        send_email(to, subject, body, action)
        return
    threading.Thread(target=send_email, args=(to, subject, body, action), daemon=True).start()