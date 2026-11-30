import asyncio
import logging
import os
import sys
from pathlib import Path
from typing import Optional, Tuple

from dotenv import load_dotenv
from fastapi_mail import ConnectionConfig, FastMail, MessageSchema, MessageType

load_dotenv()
logger = logging.getLogger(__name__)

TEMPLATE_DIR = Path(__file__).resolve().parent / "templates" / "email"

# Known provider defaults: domain -> (smtp_host, default_port)
PROVIDER_DEFAULTS = {
    "mail.ru": ("smtp.mail.ru", 465),
    "inbox.ru": ("smtp.mail.ru", 465),
    "list.ru": ("smtp.mail.ru", 465),
    "bk.ru": ("smtp.mail.ru", 465),
    "internet.ru": ("smtp.mail.ru", 465),
    "yandex.ru": ("smtp.yandex.ru", 465),
    "ya.ru": ("smtp.yandex.ru", 465),
    "yandex.com": ("smtp.yandex.ru", 465),
    "yandex.by": ("smtp.yandex.ru", 465),
    "yandex.kz": ("smtp.yandex.ru", 465),
    "gmail.com": ("smtp.gmail.com", 587),
    "googlemail.com": ("smtp.gmail.com", 587),
    "rambler.ru": ("smtp.rambler.ru", 465),
    "outlook.com": ("smtp-mail.outlook.com", 587),
    "hotmail.com": ("smtp-mail.outlook.com", 587),
}


def _parse_optional_bool(value: Optional[str]) -> Optional[bool]:
    if value is None:
        return None
    normalized = value.strip().lower()
    if normalized in ("true", "1", "yes", "on"):
        return True
    if normalized in ("false", "0", "no", "off"):
        return False
    return None


def _detect_provider(username: str) -> Tuple[str, int]:
    if "@" in username:
        domain = username.rsplit("@", 1)[1].strip().lower()
        if domain in PROVIDER_DEFAULTS:
            return PROVIDER_DEFAULTS[domain]
    return ("smtp.gmail.com", 587)


def _resolve_smtp_settings() -> dict:
    username = (os.getenv("MAIL_USERNAME") or "").strip()
    password = (os.getenv("MAIL_PASSWORD") or "").strip()
    mail_from = (os.getenv("MAIL_FROM") or username).strip()
    mail_from_name = (os.getenv("MAIL_FROM_NAME") or "StudNet").strip()

    default_host, default_port = _detect_provider(username)
    server = (os.getenv("MAIL_SERVER") or "").strip() or default_host

    raw_port = (os.getenv("MAIL_PORT") or "").strip()
    try:
        port = int(raw_port) if raw_port else default_port
    except ValueError:
        logger.warning("Invalid MAIL_PORT=%r, falling back to %s", raw_port, default_port)
        port = default_port

    explicit_ssl = _parse_optional_bool(os.getenv("MAIL_SSL_TLS"))
    explicit_starttls = _parse_optional_bool(os.getenv("MAIL_STARTTLS"))

    if explicit_ssl is None and explicit_starttls is None:
        # Auto-select transport encryption based on port
        if port == 465:
            ssl_tls = True
            starttls = False
        else:
            ssl_tls = False
            starttls = True
    else:
        ssl_tls = bool(explicit_ssl) if explicit_ssl is not None else False
        starttls = bool(explicit_starttls) if explicit_starttls is not None else (not ssl_tls)

    disable_raw = (os.getenv("DISABLE_EMAIL") or "auto").strip().lower()
    if disable_raw in ("true", "1", "yes", "on"):
        disabled = True
    elif disable_raw in ("false", "0", "no", "off"):
        disabled = False
    else:
        # "auto" (default): send real emails whenever MAIL_USERNAME & MAIL_PASSWORD are configured
        disabled = not (bool(username) and bool(password))

    expire_minutes = (os.getenv("VERIFICATION_CODE_EXPIRE_MINUTES") or "15").strip()

    return {
        "disabled": disabled,
        "username": username,
        "password": password,
        "mail_from": mail_from,
        "mail_from_name": mail_from_name,
        "server": server,
        "port": port,
        "ssl_tls": ssl_tls,
        "starttls": starttls,
        "expire_minutes": expire_minutes,
    }


SMTP_SETTINGS = _resolve_smtp_settings()
DISABLE_EMAIL = SMTP_SETTINGS["disabled"]
VERIFICATION_CODE_EXPIRE_MINUTES = SMTP_SETTINGS["expire_minutes"]

fm: Optional[FastMail] = None
if not DISABLE_EMAIL and SMTP_SETTINGS["username"] and SMTP_SETTINGS["password"]:
    try:
        conf = ConnectionConfig(
            MAIL_USERNAME=SMTP_SETTINGS["username"],
            MAIL_PASSWORD=SMTP_SETTINGS["password"],
            MAIL_FROM=SMTP_SETTINGS["mail_from"],
            MAIL_FROM_NAME=SMTP_SETTINGS["mail_from_name"],
            MAIL_PORT=SMTP_SETTINGS["port"],
            MAIL_SERVER=SMTP_SETTINGS["server"],
            MAIL_STARTTLS=SMTP_SETTINGS["starttls"],
            MAIL_SSL_TLS=SMTP_SETTINGS["ssl_tls"],
            USE_CREDENTIALS=True,
            VALIDATE_CERTS=True,
            TIMEOUT=20,
            TEMPLATE_FOLDER=TEMPLATE_DIR,
        )
        fm = FastMail(conf)
        print(
            f"[EMAIL] SMTP enabled: {SMTP_SETTINGS['server']}:{SMTP_SETTINGS['port']} "
            f"(SSL={SMTP_SETTINGS['ssl_tls']}, STARTTLS={SMTP_SETTINGS['starttls']}) "
            f"as {SMTP_SETTINGS['mail_from']}",
            flush=True,
        )
    except Exception as e:
        logger.warning("Could not configure FastMail: %s. Email sending will fall back to logs.", e)
        print(f"[EMAIL] SMTP configuration error: {e}", flush=True)
        fm = None
else:
    print(
        f"[EMAIL] SMTP disabled (DISABLE_EMAIL={DISABLE_EMAIL}, credentials_set="
        f"{bool(SMTP_SETTINGS['username'] and SMTP_SETTINGS['password'])}). "
        "Verification codes will be printed to backend logs.",
        flush=True,
    )


class EmailService:
    @staticmethod
    async def send_verification_email(email: str, code: str) -> bool:
        """Send verification code email via SMTP, or log code cleanly if SMTP is disabled/fails."""
        if DISABLE_EMAIL or not fm:
            logger.info("===> [EMAIL VERIFICATION CODE] To: %s | Code: %s <===", email, code)
            print("\n=======================================================", flush=True)
            print(f" [EMAIL VERIFICATION CODE] To: {email}", flush=True)
            print(f" CODE: {code}", flush=True)
            print(f" (DISABLE_EMAIL={DISABLE_EMAIL}, SMTP configured={bool(fm)})", flush=True)
            print("=======================================================\n", flush=True)
            return False

        try:
            message = MessageSchema(
                subject="StudNet — Код подтверждения регистрации",
                recipients=[email],
                template_body={
                    "code": code,
                    "email": email,
                    "expires_minutes": VERIFICATION_CODE_EXPIRE_MINUTES,
                },
                subtype=MessageType.html,
            )

            await fm.send_message(message, template_name="verification_email.html")
            logger.info("Verification email sent to %s via %s:%s", email, SMTP_SETTINGS["server"], SMTP_SETTINGS["port"])
            print(
                f"[EMAIL] Verification email sent to {email} via {SMTP_SETTINGS['server']}:{SMTP_SETTINGS['port']}",
                flush=True,
            )
            return True

        except Exception as e:
            logger.error("Failed to send email to %s: %s", email, e)
            # Не роняем регистрацию, выводим ошибку и код в логи как fallback
            print("\n=======================================================", flush=True)
            print(f" [FALLBACK EMAIL VERIFICATION CODE] To: {email}", flush=True)
            print(f" CODE: {code}", flush=True)
            print(
                f" Error sending via {SMTP_SETTINGS['server']}:{SMTP_SETTINGS['port']} "
                f"(SSL={SMTP_SETTINGS['ssl_tls']}, STARTTLS={SMTP_SETTINGS['starttls']}): {e}",
                flush=True,
            )
            print("=======================================================\n", flush=True)
            return False


if __name__ == "__main__":
    # Quick CLI test inside Docker:
    #   docker compose exec backend python -m src.users.auth.service.email_service recipient@example.com
    target = sys.argv[1] if len(sys.argv) > 1 else SMTP_SETTINGS["username"]
    if not target:
        print("Usage: python -m src.users.auth.service.email_service <recipient_email>")
        sys.exit(1)
    ok = asyncio.run(EmailService.send_verification_email(target, "123456"))
    sys.exit(0 if ok else 1)
