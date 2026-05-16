"""JURY-OVERVIEW
File: C:/Users/samar/OneDrive/Desktop/AgroMind/back/smartfarm/app/services/notification_service.py
Role: Voir docs/JURY_CODE_WALKTHROUGH.md pour le detail des fonctions et du flux metier.
"""

import base64
import logging
import smtplib
import ssl
from email.message import EmailMessage
from threading import Thread
from urllib.parse import urlencode
from urllib.request import Request, urlopen

from app.config import settings
from app.database import SessionLocal
from app.models import User

logger = logging.getLogger(__name__)

EVENT_RECEIVED = "received"
EVENT_APPROVED = "approved"
EVENT_ACTIVATED = "activated"
EVENT_REJECTED = "rejected"
EVENT_DEACTIVATED = "deactivated"
EVENT_REQUEST_CREATED = "request_created"
EVENT_REQUEST_STATUS_UPDATED = "request_status_updated"


# JURY-FUNC: Orchestre la logique metier pour: full name.
def _full_name(registration) -> str:
    first = str(getattr(registration, "first_name", "") or "").strip()
    last = str(getattr(registration, "last_name", "") or "").strip()
    name = f"{first} {last}".strip()
    return name or str(getattr(registration, "email", "") or "").strip()


# JURY-FUNC: Orchestre la logique metier pour: compose registration messages.
def _compose_registration_messages(registration, event: str) -> tuple[str, str, str]:
    request_id = getattr(registration, "id", None)
    name = _full_name(registration)
    note = str(getattr(registration, "admin_note", "") or "").strip()
    note_line = f"Note admin: {note}\n" if note else ""
    reason_line = f"Motif/Note admin: {note}\n" if note else ""
    farm_name = str(getattr(registration, "farm_name", "") or "").strip()
    farm_line = f"Ferme: {farm_name}\n" if farm_name else ""
    planned_line = ""
    marker = "Date installation prevue:"
    if marker.lower() in note.lower():
        for part in [chunk.strip() for chunk in note.split("|")]:
            if part.lower().startswith(marker.lower()):
                planned_line = f"{part}\n"
                break

    if event == EVENT_RECEIVED:
        subject = f"AgroMind - Demande d'inscription recue (#{request_id})"
        email_body = (
            f"Bonjour {name},\n\n"
            f"Votre demande d'inscription #{request_id} a bien ete recue.\n"
            "Statut actuel: En attente de validation admin.\n\n"
            "Nous vous informerons des prochaines etapes."
        )
        sms_body = f"AgroMind: demande #{request_id} recue. En attente validation admin."
    elif event == EVENT_APPROVED:
        subject = f"AgroMind - Demande validee (#{request_id})"
        email_body = (
            f"Bonjour {name},\n\n"
            f"Votre demande d'inscription #{request_id} a ete validee.\n"
            "Statut actuel: En attente d'installation du materiel.\n"
            f"{farm_line}{planned_line}{note_line}\n"
            "Vous serez notifie des l'activation finale de votre compte."
        )
        sms_body = f"AgroMind: demande #{request_id} validee. En attente installation."
    elif event == EVENT_ACTIVATED:
        subject = f"AgroMind - Compte active (#{request_id})"
        email_body = (
            f"Bonjour {name},\n\n"
            "Bonne nouvelle: votre installation est terminee.\n"
            f"Votre compte AgroMind est maintenant actif (demande #{request_id}).\n\n"
            "Vous pouvez vous connecter des maintenant."
        )
        sms_body = f"AgroMind: compte actif (demande #{request_id}). Vous pouvez vous connecter."
    elif event == EVENT_REJECTED:
        subject = f"AgroMind - Demande refusee (#{request_id})"
        email_body = (
            f"Bonjour {name},\n\n"
            f"Votre demande d'inscription #{request_id} a ete refusee.\n"
            f"{reason_line}\n"
            "Pour plus d'informations, veuillez contacter l'administrateur."
        )
        sms_body = f"AgroMind: demande #{request_id} refusee. Contactez l'administrateur."
    elif event == EVENT_DEACTIVATED:
        subject = f"AgroMind - Compte desactive (#{request_id})"
        email_body = (
            f"Bonjour {name},\n\n"
            f"Votre compte AgroMind associe a la demande #{request_id} a ete desactive.\n"
            f"{reason_line}\n"
            "Pour clarification, contactez l'administrateur."
        )
        sms_body = f"AgroMind: compte desactive (demande #{request_id}). Contactez l'administrateur."
    else:
        subject = f"AgroMind - Mise a jour demande (#{request_id})"
        email_body = f"Bonjour {name},\n\nVotre demande #{request_id} a ete mise a jour."
        sms_body = f"AgroMind: mise a jour demande #{request_id}."

    return subject, email_body, sms_body


# JURY-FUNC: Orchestre la logique metier pour: compose request messages.
def _compose_request_messages(request, event: str) -> tuple[str, str, str]:
    request_id = getattr(request, "id", None)
    type_label = str(getattr(request, "type", "")).replace("_", " ").capitalize()
    title = str(getattr(request, "title", "Nouvelle demande"))

    if event == EVENT_REQUEST_CREATED:
        subject = f"AgroMind - Nouvelle demande recue (#{request_id})"
        email_body = (
            "Bonjour,\n\n"
            f"Votre demande '{title}' (#{request_id}) a bien ete transmise a l'equipe technique.\n"
            f"Type: {type_label}\n"
            "Statut: En attente de traitement.\n\n"
            "Un administrateur examinera votre demande et vous repondra dans les plus brefs delais.\n"
            "Merci de votre patience."
        )
        sms_body = f"AgroMind: demande #{request_id} ({type_label}) recue. En attente de traitement."
    elif event == EVENT_REQUEST_STATUS_UPDATED:
        status = str(getattr(request, "status", "mis a jour")).replace("_", " ").capitalize()
        subject = f"AgroMind - Mise a jour de votre demande (#{request_id})"
        email_body = (
            "Bonjour,\n\n"
            f"Le statut de votre demande '{title}' (#{request_id}) a ete mis a jour.\n\n"
            f"Nouveau statut: {status}\n"
        )
        if getattr(request, "admin_note", None):
            email_body += f"Note de l'administrateur: {request.admin_note}\n"
        email_body += "\nMerci de votre confiance,\nL'equipe AgroMind."
        sms_body = f"AgroMind: statut demande #{request_id} mis a jour -> {status}."
    else:
        subject = f"AgroMind - Mise a jour demande (#{request_id})"
        email_body = f"Bonjour,\n\nVotre demande #{request_id} a ete mise a jour."
        sms_body = f"AgroMind: mise a jour demande #{request_id}."

    return subject, email_body, sms_body


# JURY-FUNC: Orchestre la logique metier pour: send email.
def _send_email(to_email: str, subject: str, body: str) -> None:
    if not settings.notifications_enabled:
        return
    if not settings.email_notifications_enabled:
        logger.info("Email notification skipped: EMAIL_NOTIFICATIONS_ENABLED is false.")
        return
    if not to_email:
        logger.info("Email notification skipped: missing recipient.")
        return
    if not settings.smtp_host or not settings.smtp_from_email:
        logger.warning("Email notification skipped: SMTP_HOST/SMTP_FROM_EMAIL not configured.")
        return

    msg = EmailMessage()
    msg["Subject"] = subject
    msg["From"] = settings.smtp_from_email
    msg["To"] = to_email
    msg.set_content(body)

    try:
        if settings.smtp_use_ssl:
            with smtplib.SMTP_SSL(
                settings.smtp_host,
                settings.smtp_port,
                timeout=settings.smtp_timeout_seconds,
                context=ssl.create_default_context(),
            ) as smtp:
                if settings.smtp_username and settings.smtp_password:
                    smtp.login(settings.smtp_username, settings.smtp_password)
                smtp.send_message(msg)
        else:
            with smtplib.SMTP(
                settings.smtp_host,
                settings.smtp_port,
                timeout=settings.smtp_timeout_seconds,
            ) as smtp:
                if settings.smtp_use_tls:
                    smtp.starttls(context=ssl.create_default_context())
                if settings.smtp_username and settings.smtp_password:
                    smtp.login(settings.smtp_username, settings.smtp_password)
                smtp.send_message(msg)
        logger.info("Email notification sent to %s (subject=%s).", to_email, subject)
    except Exception:
        logger.exception("Failed to send email notification to %s.", to_email)


# JURY-FUNC: Orchestre la logique metier pour: send sms.
def _send_sms(to_phone: str, body: str) -> None:
    if not settings.notifications_enabled:
        return
    if not settings.sms_notifications_enabled:
        logger.info("SMS notification skipped: SMS_NOTIFICATIONS_ENABLED is false.")
        return
    if not to_phone:
        logger.info("SMS notification skipped: missing recipient phone.")
        return

    sid = settings.twilio_account_sid
    token = settings.twilio_auth_token
    from_number = settings.twilio_from_number
    if not sid or not token or not from_number:
        logger.warning("SMS notification skipped: Twilio credentials are not fully configured.")
        return

    try:
        url = f"https://api.twilio.com/2010-04-01/Accounts/{sid}/Messages.json"
        payload = urlencode({"From": from_number, "To": to_phone, "Body": body}).encode("utf-8")
        auth_value = base64.b64encode(f"{sid}:{token}".encode("utf-8")).decode("ascii")
        req = Request(
            url,
            data=payload,
            headers={
                "Authorization": f"Basic {auth_value}",
                "Content-Type": "application/x-www-form-urlencoded",
            },
            method="POST",
        )
        with urlopen(req, timeout=settings.twilio_sms_timeout_seconds) as response:
            status_code = getattr(response, "status", 200)
            if status_code >= 400:
                raw = response.read().decode("utf-8", errors="ignore")
                logger.error("Failed to send SMS notification to %s. status=%s body=%s", to_phone, status_code, raw)
                return
        logger.info("SMS notification sent to %s.", to_phone)
    except Exception:
        logger.exception("Failed to send SMS notification to %s.", to_phone)


# JURY-FUNC: Orchestre la logique metier pour: notify registration status.
def notify_registration_status(registration, event: str) -> None:
    subject, email_body, sms_body = _compose_registration_messages(registration, event)
    email = str(getattr(registration, "email", "") or "").strip()
    phone = str(getattr(registration, "phone", "") or "").strip()
    _send_email(email, subject, email_body)
    _send_sms(phone, sms_body)


# JURY-FUNC: Orchestre la logique metier pour: notify registration status async.
def notify_registration_status_async(registration, event: str) -> None:
    thread = Thread(target=notify_registration_status, args=(registration, event), daemon=True)
    thread.start()


# JURY-FUNC: Orchestre la logique metier pour: notify service request status.
def notify_service_request_status(request, event: str) -> None:
    subject, email_body, sms_body = _compose_request_messages(request, event)

    payload_json = getattr(request, "payload_json", None)
    payload_json = payload_json if isinstance(payload_json, dict) else {}

    # Request ORM objects do not always expose farmer_email/farmer_phone directly.
    # Prefer explicit request fields, then fallback to payload contact fields.
    email = str(
        getattr(request, "farmer_email", "")
        or payload_json.get("contact_email", "")
        or ""
    ).strip()
    phone = str(
        getattr(request, "farmer_phone", "")
        or payload_json.get("contact_phone", "")
        or ""
    ).strip()

    # Final fallback: resolve farmer contact directly from DB using farmer_id.
    if (not email or not phone) and getattr(request, "farmer_id", None):
        db = SessionLocal()
        try:
            farmer = db.query(User).filter(User.id == request.farmer_id).first()
            if farmer:
                if not email:
                    email = str(getattr(farmer, "email", "") or "").strip()
                if not phone:
                    phone = str(getattr(farmer, "phone", "") or "").strip()
        finally:
            db.close()

    if email:
        _send_email(email, subject, email_body)
    else:
        logger.warning(
            "Service-request email notification skipped: farmer recipient email not found (request_id=%s).",
            getattr(request, "id", None),
        )
    if phone:
        _send_sms(phone, sms_body)

    admin_email = settings.admin_email or settings.smtp_from_email
    if admin_email and email and admin_email.lower() != email.lower():
        admin_subject = f"[ADMIN] {subject}"
        admin_body = f"Nouvelle demande de {getattr(request, 'farmer_name', 'Inconnu')}:\n\n{email_body}"
        _send_email(admin_email, admin_subject, admin_body)


# JURY-FUNC: Orchestre la logique metier pour: notify service request status async.
def notify_service_request_status_async(request, event: str) -> None:
    thread = Thread(target=notify_service_request_status, args=(request, event), daemon=True)
    thread.start()
