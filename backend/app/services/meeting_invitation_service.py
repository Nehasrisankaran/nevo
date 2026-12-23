import base64
import logging
import os
import smtplib
from email.mime.base import MIMEBase
from email.mime.multipart import MIMEMultipart
from email.mime.text import MIMEText
from email import encoders
from typing import List, Optional
from urllib.parse import quote

import requests

from app.services.teams_client import _get_app_token, _graph_headers, TEAMS_SENDER_EMAIL

log = logging.getLogger(__name__)


def build_teams_meeting_html(
    title: str,
    start_time_str: str,
    end_time_str: str,
    join_link: str,
    meeting_number: str,
    passcode: str,
    organizer_name: str,
    description: Optional[str] = None,
    outlook_web_url: Optional[str] = None,
) -> str:
    """Build a professional HTML email matching Microsoft Teams meeting invitation style."""
    return f"""
    <!DOCTYPE html>
    <html>
    <head>
      <meta charset="utf-8">
      <meta name="viewport" content="width=device-width, initial-scale=1.0">
      <title>{title}</title>
      <style>
        body {{ font-family: 'Segoe UI', Helvetica, Arial, sans-serif; background-color: #f3f4f6; margin: 0; padding: 20px; }}
        .container {{ max-width: 600px; margin: 0 auto; background: #ffffff; border-radius: 12px; overflow: hidden; border: 1px solid #e5e7eb; box-shadow: 0 4px 6px -1px rgba(0,0,0,0.05); }}
        .header {{ background: linear-gradient(135deg, #464EB8 0%, #3B429F 100%); padding: 24px; color: #ffffff; text-align: left; }}
        .header h1 {{ margin: 0 0 6px 0; font-size: 20px; font-weight: 700; color: #ffffff; }}
        .header p {{ margin: 0; font-size: 13px; opacity: 0.9; color: #E0E7FF; }}
        .content {{ padding: 28px 24px; }}
        .meta-card {{ background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 10px; padding: 16px; margin-bottom: 24px; }}
        .meta-item {{ margin-bottom: 8px; font-size: 13px; color: #475569; }}
        .meta-item strong {{ color: #1e293b; font-weight: 600; display: inline-block; width: 100px; }}
        .btn-join {{ display: inline-block; background-color: #464EB8; color: #ffffff !important; text-decoration: none; padding: 12px 28px; border-radius: 8px; font-weight: 700; font-size: 14px; margin: 12px 0 20px 0; box-shadow: 0 2px 4px rgba(70,78,184,0.25); }}
        .coords-box {{ background: #eff6ff; border-left: 4px solid #464EB8; padding: 14px; border-radius: 6px; font-size: 12px; color: #334155; margin-bottom: 20px; }}
        .coords-box strong {{ color: #1e293b; }}
        .footer {{ background: #f8fafc; border-top: 1px solid #e2e8f0; padding: 16px 24px; text-align: center; font-size: 11px; color: #94a3b8; }}
      </style>
    </head>
    <body>
      <div class="container">
        <!-- Teams Branded Header -->
        <div class="header">
          <h1>Microsoft Teams Meeting Invitation</h1>
          <p>Organized by {organizer_name} via PMAgent HRMS</p>
        </div>

        <div class="content">
          <h2 style="margin: 0 0 16px 0; font-size: 18px; color: #0f172a;">{title}</h2>

          {f'<p style="font-size: 13px; color: #64748b; margin-bottom: 20px;">{description}</p>' if description else ''}

          <!-- Meeting Time Details -->
          <div class="meta-card">
            <div class="meta-item"><strong>Start Time:</strong> {start_time_str} UTC</div>
            <div class="meta-item"><strong>End Time:</strong> {end_time_str} UTC</div>
            <div class="meta-item"><strong>Platform:</strong> Microsoft Teams Video & Audio</div>
            <div class="meta-item"><strong>Organizer:</strong> {organizer_name}</div>
          </div>

          <!-- Join Button -->
          <div style="text-align: center; margin: 24px 0;">
            <a href="{join_link}" target="_blank" class="btn-join">👉 Join Microsoft Teams Meeting</a>
            <div style="font-size: 11px; color: #94a3b8; margin-top: 6px;">Click to join via Microsoft Teams app or web browser</div>
          </div>

          <!-- Conference Coordinates -->
          <div class="coords-box">
            <div><strong>Meeting ID:</strong> {meeting_number}</div>
            <div style="margin-top: 4px;"><strong>Passcode:</strong> {passcode}</div>
            <div style="margin-top: 8px; word-break: break-all;">
              <strong>Direct Link:</strong> <a href="{join_link}" style="color: #464EB8;">{join_link}</a>
            </div>
          </div>

          {f'<div style="text-align: center; margin-top: 16px;"><a href="{outlook_web_url}" target="_blank" style="font-size: 12px; color: #2563eb; text-decoration: underline;">Open in Microsoft Outlook Calendar Web</a></div>' if outlook_web_url else ''}
        </div>

        <div class="footer">
          This calendar invitation is automatically synced with Microsoft Outlook and Teams.<br/>
          An official .ics calendar invite is attached to add this meeting to your Outlook calendar automatically.
        </div>
      </div>
    </body>
    </html>
    """


def send_teams_and_outlook_invitations(
    meeting_title: str,
    start_time: str,
    end_time: str,
    join_link: str,
    meeting_number: str,
    passcode: str,
    ics_content: str,
    recipient_emails: List[str],
    organizer_name: str,
    description: Optional[str] = None,
    outlook_web_url: Optional[str] = None,
) -> dict:
    """
    Send real Microsoft Teams & Outlook calendar invitation emails to each and every recipient.
    Uses Microsoft Graph API (sendMail) with an attached .ics file so Outlook automatically adds it.
    Falls back to SMTP if Graph API is unavailable.
    """
    cleaned_recipients = [e.strip() for e in recipient_emails if e and "@" in e]
    if not cleaned_recipients:
        return {"sent": False, "error": "No valid attendee emails provided"}

    sender = TEAMS_SENDER_EMAIL or os.getenv("TEAMS_SENDER_EMAIL", "pmagent@fanamdigital.com")
    subject = f"Invitation: {meeting_title} – Microsoft Teams Meeting"

    html_body = build_teams_meeting_html(
        title=meeting_title,
        start_time_str=start_time,
        end_time_str=end_time,
        join_link=join_link,
        meeting_number=meeting_number,
        passcode=passcode,
        organizer_name=organizer_name,
        description=description,
        outlook_web_url=outlook_web_url,
    )

    # 1. Primary Method: Microsoft Graph API sendMail (with .ics attachment)
    token = _get_app_token()
    if token:
        try:
            ics_b64 = base64.b64encode(ics_content.encode("utf-8")).decode("utf-8")
            url = f"https://graph.microsoft.com/v1.0/users/{sender}/sendMail"
            payload = {
                "message": {
                    "subject": subject,
                    "body": {
                        "contentType": "HTML",
                        "content": html_body,
                    },
                    "toRecipients": [
                        {"emailAddress": {"address": email}} for email in cleaned_recipients
                    ],
                    "attachments": [
                        {
                            "@odata.type": "#microsoft.graph.fileAttachment",
                            "name": "meeting_invite.ics",
                            "contentType": "text/calendar; method=REQUEST; charset=UTF-8",
                            "contentBytes": ics_b64,
                        }
                    ],
                },
                "saveToSentItems": "false",
            }

            resp = requests.post(url, headers=_graph_headers(token), json=payload, timeout=30)
            if resp.status_code == 202:
                log.info("Microsoft Graph meeting invite sent to %s | %s", cleaned_recipients, subject)
                return {
                    "sent": True,
                    "method": "Microsoft Graph API",
                    "recipients": cleaned_recipients,
                    "subject": subject,
                }
            else:
                log.warning("Graph sendMail failed (%s): %s", resp.status_code, resp.text)
        except Exception as e:
            log.error("Microsoft Graph sendMail exception: %s", e)

    # 2. Fallback: Standard SMTP with text/calendar MIME
    smtp_user = os.getenv("SMTP_USER", "")
    smtp_pass = os.getenv("SMTP_PASSWORD", "")
    smtp_host = os.getenv("SMTP_HOST", "smtp.gmail.com")
    smtp_port = int(os.getenv("SMTP_PORT", "587"))

    if smtp_user and smtp_pass:
        try:
            msg = MIMEMultipart("mixed")
            msg["Subject"] = subject
            msg["From"] = smtp_user
            msg["To"] = ", ".join(cleaned_recipients)

            # HTML part
            part_html = MIMEText(html_body, "html")
            msg.attach(part_html)

            # ICS Calendar attachment
            part_ics = MIMEBase("text", "calendar", method="REQUEST", name="invite.ics")
            part_ics.set_payload(ics_content)
            encoders.encode_base64(part_ics)
            part_ics.add_header("Content-Class", "urn:content-classes:calendarmessage")
            part_ics.add_header("Content-Disposition", 'attachment; filename="invite.ics"')
            msg.attach(part_ics)

            with smtplib.SMTP(smtp_host, smtp_port) as server:
                server.starttls()
                server.login(smtp_user, smtp_pass)
                server.sendmail(smtp_user, cleaned_recipients, msg.as_string())

            return {
                "sent": True,
                "method": "SMTP",
                "recipients": cleaned_recipients,
                "subject": subject,
            }
        except Exception as e:
            log.warning("SMTP invite send fail: %s", e)

    return {
        "sent": False,
        "error": "Failed to send email invites via Microsoft Graph or SMTP",
        "recipients": cleaned_recipients,
    }
