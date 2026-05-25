
import base64
import json
import logging
import re
import smtplib
import ssl
from email.message import EmailMessage
from threading import Thread
from urllib.parse import quote, urlencode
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


REGISTRATION_EVENT_LABELS = {
    EVENT_RECEIVED: "Demande d'inscription recue",
    EVENT_APPROVED: "Demande validee - installation planifiee",
    EVENT_ACTIVATED: "Compte active",
    EVENT_REJECTED: "Demande refusee",
    EVENT_DEACTIVATED: "Compte desactive",
}

REQUEST_STATUS_LABELS = {
    "pending": "En attente de traitement",
    "approved": "Approuvee",
    "approved_waiting_installation": "Installation planifiee",
    "mark_installed": "Installation realisee",
    "completed": "Cloturee",
    "rejected": "Refusee",
    "cancelled": "Annulee",
}

REQUEST_TYPE_LABELS = {
    "maintenance_node": "Maintenance d'un noeud",
    "extension_zone": "Extension de zone",
    "modification_zone": "Modification de zone",
    "reduction_zone": "Reduction de zone",
}


def _normalize_phone_number(phone: str) -> str:
    raw = str(phone or "").strip()
    if not raw:
        return ""
    if raw.startswith("+"):
        return "+" + re.sub(r"\D", "", raw[1:])

    digits = re.sub(r"\D", "", raw)
    if not digits:
        return ""
    if len(digits) == 8:
        return f"{settings.sms_default_country_code}{digits}"
    if digits.startswith("00"):
        return f"+{digits[2:]}"
    return f"+{digits}" if not raw.startswith("+") else raw


# JURY-FUNC: Orchestre la logique metier pour: full name.
def _full_name(registration) -> str:
    first = str(getattr(registration, "first_name", "") or "").strip()
    last = str(getattr(registration, "last_name", "") or "").strip()
    name = f"{first} {last}".strip()
    return name or str(getattr(registration, "email", "") or "").strip()


def _clean(value, default: str = "--") -> str:
    text = str(value or "").strip()
    return text or default


def _line(label: str, value) -> str:
    return f"- {label}: {_clean(value)}"


def _footer() -> str:
    return (
        "Cordialement,\n"
        "Equipe AgroMind\n\n"
        "Ce message est genere automatiquement par la plateforme AgroMind."
    )


def _extract_planned_installation(note: str) -> str:
    marker = "Date installation prevue:"
    for part in [chunk.strip() for chunk in str(note or "").split("|")]:
        if part.lower().startswith(marker.lower()):
            return part.split(":", 1)[1].strip()
    return ""


def _registration_summary(registration) -> list[str]:
    zones = getattr(registration, "zones_json", None)
    zones_count = len(zones) if isinstance(zones, list) else 0
    return [
        _line("Reference", f"#{getattr(registration, 'id', None)}"),
        _line("Agriculteur", _full_name(registration)),
        _line("Email", getattr(registration, "email", None)),
        _line("Telephone", getattr(registration, "phone", None)),
        _line("Ferme", getattr(registration, "farm_name", None)),
        _line("Localisation", getattr(registration, "location", None)),
        _line("Surface totale", getattr(registration, "total_surface", None)),
        _line("Nombre de zones", zones_count if zones_count else "--"),
    ]


def _service_request_summary(request) -> list[str]:
    payload_json = getattr(request, "payload_json", None)
    payload_json = payload_json if isinstance(payload_json, dict) else {}
    farmer_name = getattr(request, "farmer_name", None) or payload_json.get("farmer_name")
    contact_email = getattr(request, "farmer_email", None) or payload_json.get("contact_email")
    contact_phone = getattr(request, "farmer_phone", None) or payload_json.get("contact_phone")
    status_label = REQUEST_STATUS_LABELS.get(str(getattr(request, "status", "") or ""), getattr(request, "status", None))
    type_label = REQUEST_TYPE_LABELS.get(str(getattr(request, "type", "") or ""), getattr(request, "type", None))
    return [
        _line("Reference", f"#{getattr(request, 'id', None)}"),
        _line("Objet", getattr(request, "title", None)),
        _line("Type", type_label),
        _line("Statut", status_label),
        _line("Priorite", getattr(request, "priority", None)),
        _line("Agriculteur", farmer_name),
        _line("Email", contact_email),
        _line("Telephone", contact_phone),
    ]


# JURY-FUNC: Orchestre la logique metier pour: compose registration messages.
def _compose_registration_messages(registration, event: str) -> tuple[str, str, str]:
    request_id = getattr(registration, "id", None)
    name = _full_name(registration)
    note = str(getattr(registration, "admin_note", "") or "").strip()
    planned_installation = _extract_planned_installation(note)
    summary = "\n".join(_registration_summary(registration))

    if event == EVENT_RECEIVED:
        subject = f"AgroMind | Demande d'inscription recue #{request_id}"
        email_body = (
            f"Bonjour {name},\n\n"
            "Nous confirmons la reception de votre demande d'inscription sur AgroMind.\n\n"
            "Statut actuel: en attente de validation par l'equipe administrative.\n\n"
            "Resume de la demande:\n"
            f"{summary}\n\n"
            "Prochaine etape: un administrateur verifie les informations de la ferme. "
            "Vous recevrez une notification des que la demande sera traitee.\n\n"
            f"{_footer()}"
        )
        sms_body = f"AgroMind: demande #{request_id} recue. En attente validation admin."
    elif event == EVENT_APPROVED:
        subject = f"AgroMind | Demande validee #{request_id}"
        email_body = (
            f"Bonjour {name},\n\n"
            "Votre demande d'inscription a ete validee par l'equipe AgroMind.\n\n"
            "Statut actuel: installation du dispositif en attente.\n\n"
            "Resume de la demande:\n"
            f"{summary}\n"
            f"{_line('Date installation prevue', planned_installation)}\n"
            f"{_line('Note administrative', note)}\n\n"
            "Prochaine etape: l'installation sera confirmee apres association des noeuds "
            "et reception des premieres donnees capteurs.\n\n"
            f"{_footer()}"
        )
        sms_body = f"AgroMind: demande #{request_id} validee. En attente installation."
    elif event == EVENT_ACTIVATED:
        subject = f"AgroMind | Compte active #{request_id}"
        email_body = (
            f"Bonjour {name},\n\n"
            "Votre installation est maintenant confirmee et votre compte AgroMind est actif.\n\n"
            "Resume de la demande:\n"
            f"{summary}\n\n"
            "Vous pouvez vous connecter et consulter le tableau de bord, les mesures capteurs, "
            "les alertes et les rapports de votre ferme.\n\n"
            f"{_footer()}"
        )
        sms_body = f"AgroMind: compte actif (demande #{request_id}). Vous pouvez vous connecter."
    elif event == EVENT_REJECTED:
        subject = f"AgroMind | Demande refusee #{request_id}"
        email_body = (
            f"Bonjour {name},\n\n"
            "Apres verification, votre demande d'inscription n'a pas pu etre validee.\n\n"
            "Resume de la demande:\n"
            f"{summary}\n"
            f"{_line('Motif', note)}\n\n"
            "Vous pouvez contacter l'equipe AgroMind pour corriger les informations et deposer "
            "une nouvelle demande si necessaire.\n\n"
            f"{_footer()}"
        )
        sms_body = f"AgroMind: demande #{request_id} refusee. Contactez l'administrateur."
    elif event == EVENT_DEACTIVATED:
        subject = f"AgroMind | Compte desactive #{request_id}"
        email_body = (
            f"Bonjour {name},\n\n"
            "Votre compte AgroMind a ete desactive par l'administration.\n\n"
            "Resume de la demande:\n"
            f"{summary}\n"
            f"{_line('Motif', note)}\n\n"
            "Pour toute clarification, veuillez contacter l'equipe AgroMind.\n\n"
            f"{_footer()}"
        )
        sms_body = f"AgroMind: compte desactive (demande #{request_id}). Contactez l'administrateur."
    else:
        subject = f"AgroMind | Mise a jour demande #{request_id}"
        email_body = (
            f"Bonjour {name},\n\n"
            "Votre demande AgroMind a ete mise a jour.\n\n"
            f"{summary}\n\n"
            f"{_footer()}"
        )
        sms_body = f"AgroMind: mise a jour demande #{request_id}."

    return subject, email_body, sms_body


def _compose_registration_admin_message(registration, event: str) -> tuple[str, str]:
    request_id = getattr(registration, "id", None)
    status_label = REGISTRATION_EVENT_LABELS.get(event, "Mise a jour inscription")
    note = str(getattr(registration, "admin_note", "") or "").strip()
    subject = f"AgroMind Admin | {status_label} #{request_id}"
    body = (
        "Bonjour,\n\n"
        "Une demande d'inscription farmer a ete mise a jour dans AgroMind.\n\n"
        "Synthese administrative:\n"
        f"{chr(10).join(_registration_summary(registration))}\n"
        f"{_line('Statut notification', status_label)}\n"
        f"{_line('Note administrative', note)}\n\n"
        "Action recommandee: verifier le dossier dans le dashboard administrateur si une action reste requise.\n\n"
        f"{_footer()}"
    )
    return subject, body


# JURY-FUNC: Orchestre la logique metier pour: compose request messages.
def _compose_request_messages(request, event: str) -> tuple[str, str, str]:
    request_id = getattr(request, "id", None)
    type_label = REQUEST_TYPE_LABELS.get(str(getattr(request, "type", "") or ""), _clean(getattr(request, "type", None)))
    title = _clean(getattr(request, "title", "Nouvelle demande"))
    summary = "\n".join(_service_request_summary(request))

    if event == EVENT_REQUEST_CREATED:
        subject = f"AgroMind | Demande de service recue #{request_id}"
        email_body = (
            "Bonjour,\n\n"
            "Nous confirmons la reception de votre demande de service.\n\n"
            "Resume de la demande:\n"
            f"{summary}\n\n"
            "Prochaine etape: l'equipe AgroMind analysera la demande et mettra a jour son statut "
            "depuis le dashboard administrateur.\n\n"
            f"{_footer()}"
        )
        sms_body = f"AgroMind: demande #{request_id} ({type_label}) recue. En attente de traitement."
    elif event == EVENT_REQUEST_STATUS_UPDATED:
        status = REQUEST_STATUS_LABELS.get(str(getattr(request, "status", "") or ""), _clean(getattr(request, "status", "mis a jour")))
        subject = f"AgroMind | Mise a jour demande de service #{request_id}"
        email_body = (
            "Bonjour,\n\n"
            f"Le statut de votre demande '{title}' a ete mis a jour.\n\n"
            "Resume de la demande:\n"
            f"{summary}\n"
            f"{_line('Nouveau statut', status)}\n"
        )
        if getattr(request, "admin_note", None):
            email_body += f"{_line('Note administrative', request.admin_note)}\n"
        email_body += f"\n{_footer()}"
        sms_body = f"AgroMind: statut demande #{request_id} mis a jour -> {status}."
    else:
        subject = f"AgroMind | Mise a jour demande #{request_id}"
        email_body = (
            "Bonjour,\n\n"
            "Votre demande AgroMind a ete mise a jour.\n\n"
            f"{summary}\n\n"
            f"{_footer()}"
        )
        sms_body = f"AgroMind: mise a jour demande #{request_id}."

    return subject, email_body, sms_body


def _compose_request_admin_message(request, event: str) -> tuple[str, str]:
    request_id = getattr(request, "id", None)
    title = _clean(getattr(request, "title", "Nouvelle demande"))
    action = "Nouvelle demande de service" if event == EVENT_REQUEST_CREATED else "Mise a jour demande de service"
    subject = f"AgroMind Admin | {action} #{request_id}"
    body = (
        "Bonjour,\n\n"
        f"{action} dans AgroMind.\n\n"
        "Synthese administrative:\n"
        f"{chr(10).join(_service_request_summary(request))}\n"
        f"{_line('Titre', title)}\n"
        f"{_line('Description', getattr(request, 'description', None))}\n"
        f"{_line('Note administrative', getattr(request, 'admin_note', None))}\n\n"
        "Action recommandee: ouvrir le dashboard administrateur pour traiter ou suivre cette demande.\n\n"
        f"{_footer()}"
    )
    return subject, body


# JURY-FUNC: Orchestre la logique metier pour: send password reset code email.
def send_password_reset_code_email(to_email: str, code: str, minutes_valid: int = 10) -> bool:
    subject = "AgroMind | Code de reinitialisation du mot de passe"
    body = (
        "Bonjour,\n\n"
        "Vous avez demande la reinitialisation de votre mot de passe AgroMind.\n\n"
        f"Code de verification: {code}\n"
        f"Validite: {minutes_valid} minutes.\n\n"
        "Si vous n'etes pas a l'origine de cette demande, ignorez ce message.\n\n"
        f"{_footer()}"
    )
    return _send_email(to_email, subject, body)


# JURY-FUNC: Orchestre la logique metier pour: send signup email verification code.
def send_signup_email_verification_code(to_email: str, code: str, minutes_valid: int = 10) -> bool:
    subject = "AgroMind | Code de verification email"
    body = (
        "Bonjour,\n\n"
        "Voici votre code de verification pour finaliser l'inscription AgroMind.\n\n"
        f"Code de verification: {code}\n"
        f"Validite: {minutes_valid} minutes.\n\n"
        "Si vous n'etes pas a l'origine de cette demande, ignorez ce message.\n\n"
        f"{_footer()}"
    )
    return _send_email(to_email, subject, body)


# JURY-FUNC: Orchestre la logique metier pour: send email.
def _send_email(to_email: str, subject: str, body: str) -> bool:
    if not settings.notifications_enabled:
        return False
    if not settings.email_notifications_enabled:
        logger.info("Email notification skipped: EMAIL_NOTIFICATIONS_ENABLED is false.")
        return False
    if not to_email:
        logger.info("Email notification skipped: missing recipient.")
        return False
    if settings.brevo_api_key:
        # JURY: En production on privilegie Brevo API (HTTPS) au lieu de SMTP,
        # car certains hebergeurs free bloquent les ports SMTP.
        return _send_email_brevo(to_email, subject, body)
    if not settings.smtp_host or not settings.smtp_from_email:
        logger.warning("Email notification skipped: BREVO_API_KEY or SMTP_HOST/SMTP_FROM_EMAIL not configured.")
        return False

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
        return True
    except Exception:
        logger.exception("Failed to send email notification to %s.", to_email)
        return False


def _send_email_brevo(to_email: str, subject: str, body: str) -> bool:
    sender_email = settings.brevo_sender_email or settings.smtp_from_email or settings.smtp_username
    if not sender_email:
        logger.warning("Brevo email skipped: BREVO_SENDER_EMAIL or SMTP_FROM_EMAIL is missing.")
        return False

    payload = {
        "sender": {
            "name": settings.brevo_sender_name or "AgroMind",
            "email": sender_email,
        },
        "to": [{"email": to_email}],
        "subject": subject,
        "textContent": body,
    }
    req = Request(
        "https://api.brevo.com/v3/smtp/email",
        data=json.dumps(payload).encode("utf-8"),
        headers={
            "accept": "application/json",
            "api-key": settings.brevo_api_key,
            "content-type": "application/json",
        },
        method="POST",
    )
    try:
        with urlopen(req, timeout=settings.smtp_timeout_seconds) as response:
            status_code = getattr(response, "status", 200)
            if status_code >= 400:
                raw = response.read().decode("utf-8", errors="ignore")
                logger.error("Failed to send Brevo email to %s. status=%s body=%s", to_email, status_code, raw)
                return False
        logger.info("Brevo email notification sent to %s (subject=%s).", to_email, subject)
        return True
    except Exception:
        logger.exception("Failed to send Brevo email notification to %s.", to_email)
        return False


# JURY-FUNC: Orchestre la logique metier pour: send sms.
def _send_sms(to_phone: str, body: str) -> None:
    if not settings.notifications_enabled:
        return
    if not settings.sms_notifications_enabled:
        logger.info("SMS notification skipped: SMS_NOTIFICATIONS_ENABLED is false.")
        return
    to_phone = _normalize_phone_number(to_phone)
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


def _send_whatsapp_callmebot(to_phone: str, body: str) -> None:
    if not settings.notifications_enabled:
        return
    if not settings.whatsapp_notifications_enabled:
        logger.info("WhatsApp notification skipped: WHATSAPP_NOTIFICATIONS_ENABLED is false.")
        return
    if not settings.whatsapp_api_key:
        logger.warning("WhatsApp notification skipped: missing WHATSAPP_API_KEY.")
        return

    to_phone = _normalize_phone_number(to_phone)
    if not to_phone:
        logger.info("WhatsApp notification skipped: missing recipient phone.")
        return

    try:
        url = (
            "https://api.callmebot.com/whatsapp.php"
            f"?phone={quote(to_phone)}"
            f"&text={quote(body[:1200])}"
            f"&apikey={quote(str(settings.whatsapp_api_key))}"
        )
        req = Request(url, method="GET")
        with urlopen(req, timeout=settings.whatsapp_timeout_seconds) as response:
            status_code = getattr(response, "status", 200)
            raw = response.read().decode("utf-8", errors="ignore")
            if status_code >= 400 or "error" in raw.lower():
                logger.error(
                    "Failed to send WhatsApp notification to %s. status=%s body=%s",
                    to_phone,
                    status_code,
                    raw,
                )
                return
        logger.info("WhatsApp notification sent to %s.", to_phone)
    except Exception:
        logger.exception("Failed to send WhatsApp notification to %s.", to_phone)


def _send_telegram_message(chat_id: str, body: str) -> None:
    if not settings.notifications_enabled:
        return
    if not settings.telegram_notifications_enabled:
        logger.info("Telegram notification skipped: TELEGRAM_NOTIFICATIONS_ENABLED is false.")
        return
    if not settings.telegram_bot_token:
        logger.warning("Telegram notification skipped: missing TELEGRAM_BOT_TOKEN.")
        return
    chat_id = str(chat_id or "").strip()
    if not chat_id:
        logger.info("Telegram notification skipped: missing chat_id.")
        return

    try:
        url = f"https://api.telegram.org/bot{settings.telegram_bot_token}/sendMessage"
        payload = urlencode(
            {
                "chat_id": chat_id,
                "text": body[:3900],
                "disable_web_page_preview": "true",
            }
        ).encode("utf-8")
        req = Request(
            url,
            data=payload,
            headers={"Content-Type": "application/x-www-form-urlencoded"},
            method="POST",
        )
        try:
            response_ctx = urlopen(req, timeout=settings.telegram_timeout_seconds)
        except Exception as ssl_exc:
            reason = getattr(ssl_exc, "reason", None)
            is_cert_error = (
                isinstance(ssl_exc, ssl.SSLCertVerificationError)
                or isinstance(reason, ssl.SSLCertVerificationError)
                or "CERTIFICATE_VERIFY_FAILED" in str(ssl_exc)
            )
            if not is_cert_error:
                raise
            logger.warning("Telegram SSL certificate verification failed; retrying with demo SSL context.")
            response_ctx = urlopen(
                req,
                timeout=settings.telegram_timeout_seconds,
                context=ssl._create_unverified_context(),
            )

        with response_ctx as response:
            status_code = getattr(response, "status", 200)
            raw = response.read().decode("utf-8", errors="ignore")
            if status_code >= 400 or '"ok":false' in raw.lower():
                logger.error(
                    "Failed to send Telegram notification. status=%s body=%s",
                    status_code,
                    raw,
                )
                return
        logger.info("Telegram notification sent to chat_id=%s.", chat_id)
    except Exception:
        logger.exception("Failed to send Telegram notification.")


# JURY-FUNC: Orchestre la logique metier pour: notify registration status.
def notify_registration_status(registration, event: str) -> None:
    subject, email_body, sms_body = _compose_registration_messages(registration, event)
    email = str(getattr(registration, "email", "") or "").strip()
    phone = str(getattr(registration, "phone", "") or "").strip()
    _send_email(email, subject, email_body)
    _send_sms(phone, sms_body)

    admin_email = settings.admin_email or settings.smtp_from_email
    if admin_email and email and admin_email.lower() != email.lower():
        admin_subject, admin_body = _compose_registration_admin_message(registration, event)
        _send_email(admin_email, admin_subject, admin_body)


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
                farmer_first = str(getattr(farmer, "first_name", "") or "").strip()
                farmer_last = str(getattr(farmer, "last_name", "") or "").strip()
                farmer_name = f"{farmer_first} {farmer_last}".strip() or str(getattr(farmer, "email", "") or "").strip()
                if farmer_name:
                    setattr(request, "farmer_name", farmer_name)
                if not email:
                    email = str(getattr(farmer, "email", "") or "").strip()
                if not phone:
                    phone = str(getattr(farmer, "phone", "") or "").strip()
        finally:
            db.close()

    if email:
        setattr(request, "farmer_email", email)
        _send_email(email, subject, email_body)
    else:
        logger.warning(
            "Service-request email notification skipped: farmer recipient email not found (request_id=%s).",
            getattr(request, "id", None),
        )
    if phone:
        setattr(request, "farmer_phone", phone)
        _send_sms(phone, sms_body)

    admin_email = settings.admin_email or settings.smtp_from_email
    if admin_email and email and admin_email.lower() != email.lower():
        admin_subject, admin_body = _compose_request_admin_message(request, event)
        _send_email(admin_email, admin_subject, admin_body)


# JURY-FUNC: Orchestre la logique metier pour: notify service request status async.
def notify_service_request_status_async(request, event: str) -> None:
    thread = Thread(target=notify_service_request_status, args=(request, event), daemon=True)
    thread.start()


def notify_fire_risk_alert(farmer_phone: str, zone_name: str, node_id: str | None, score: int, action: str) -> None:
    farmer_phone = str(
        farmer_phone
        or settings.whatsapp_alert_phone
        or settings.fire_alert_phone
        or ""
    ).strip()
    zone_label = _clean(zone_name, "zone inconnue")
    node_label = _clean(node_id, "noeud inconnu")
    message = (
        f"AgroMind ALERTE: risque incendie {score}% dans {zone_label} "
        f"({node_label}). Verifiez immediatement. {action}"
    )
    if settings.telegram_notifications_enabled:
        _send_telegram_message(settings.telegram_fire_alert_chat_id or "", message)
    elif settings.whatsapp_notifications_enabled:
        _send_whatsapp_callmebot(farmer_phone, message)
    else:
        _send_sms(str(farmer_phone or "").strip(), message[:1500])


def notify_fire_risk_alert_async(
    farmer_phone: str,
    zone_name: str,
    node_id: str | None,
    score: int,
    action: str,
) -> None:
    thread = Thread(
        target=notify_fire_risk_alert,
        args=(farmer_phone, zone_name, node_id, score, action),
        daemon=True,
    )
    thread.start()
