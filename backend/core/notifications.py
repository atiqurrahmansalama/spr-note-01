import logging
import json
import re
from decimal import Decimal
from django.conf import settings
from django.utils import timezone
from django.core.mail import EmailMultiAlternatives, send_mail, get_connection
from django.core.mail.backends.smtp import EmailBackend
from .notifications_engine import (
    DEFAULT_SYSTEM_TEMPLATES,
    render_template_text,
    build_branded_email_html,
    get_student_guardian_info,
    build_erp_notification_context,
)

logger = logging.getLogger('core')


def seed_default_templates(institution):
    """
    Seeds live system templates for an institution and removes unused legacy system defaults
    for triggers not yet activated.
    """
    from core.models import NotificationTemplate
    live_events = ("NEW_ADMISSION", "DAILY_REPORT_SAVED")
    # Remove only uncustomized system-default templates for inactive placeholder events
    NotificationTemplate.objects.filter(
        institution=institution,
        is_system_default=True,
    ).exclude(event_type__in=live_events).delete()

    created_count = 0
    for tpl_data in DEFAULT_SYSTEM_TEMPLATES:
        obj, created = NotificationTemplate.objects.get_or_create(
            institution=institution,
            event_type=tpl_data["event_type"],
            defaults={
                "name": tpl_data["name"],
                "scope_id": tpl_data.get("scope_id", ""),
                "subject": tpl_data["subject"],
                "body": tpl_data["body"],
                "available_tags": tpl_data["available_tags"],
                "default_channels": tpl_data.get("default_channels", ["IN_APP", "SMS"]),
                "notification_type": tpl_data.get("notification_type", "INFO"),
                "is_quick_action": True,
                "is_system_default": True,
            }
        )
        if created:
            created_count += 1
        elif not obj.scope_id and tpl_data.get("scope_id"):
            obj.scope_id = tpl_data["scope_id"]
            obj.default_channels = obj.default_channels or tpl_data.get("default_channels", ["IN_APP", "SMS"])
            obj.save(update_fields=["scope_id", "default_channels"])
    return created_count


# ==============================================================================
# DYNAMIC VARIABLE REPLACEMENT ENGINE (Delegated to notifications_engine)
# ==============================================================================

def interpolate_template_variables(text, context):
    """
    Backward-compatible entrypoint delegating to DocLab-parity render_template_text.
    Supports {key}, {{key}}, filters (|upper, |default, |bengali_digits), and {{#if}}.
    """
    return render_template_text(text, context)


# ==============================================================================
# GATEWAY PROVIDER DISPATCH HANDLERS
# ==============================================================================

def send_sms_via_provider(gateway_config, phone_number, message_text):
    """
    Dispatches SMS through configured SMS provider (SSL Wireless, Greenweb, Twilio, BulkSMS BD).
    Falls back gracefully to SIMULATED mode if credentials are empty or network fails.
    """
    if not phone_number:
        return {"status": "FAILED", "error": "No recipient phone number provided", "response": {}}

    # Normalize BD phone number format
    cleaned_phone = re.sub(r'[^\d+]', '', phone_number)
    if cleaned_phone.startswith('01') and len(cleaned_phone) == 11:
        cleaned_phone = '+88' + cleaned_phone
    elif cleaned_phone.startswith('8801') and len(cleaned_phone) == 13:
        cleaned_phone = '+' + cleaned_phone

    if not gateway_config or not gateway_config.is_active or not gateway_config.api_key:
        logger.info(f"[SMS SIMULATED] Provider: {gateway_config.provider_name if gateway_config else 'None'} | To: {cleaned_phone} | Msg: {message_text[:80]}")
        return {
            "status": "SIMULATED",
            "provider": gateway_config.provider_name if gateway_config else "SIMULATOR",
            "response": {"note": "Simulated in development / inactive credentials", "phone": cleaned_phone, "length": len(message_text)},
        }

    provider = gateway_config.provider_name
    api_key = gateway_config.api_key
    sender_id = gateway_config.sender_id_or_phone or ""

    try:
        import requests

        if provider == 'SSL_WIRELESS':
            # SSL Wireless Bangladesh API
            url = gateway_config.api_url or "https://smsplus.sslwireless.com/api/v3/send-sms"
            payload = {
                "api_token": api_key,
                "sid": sender_id,
                "msisdn": cleaned_phone.replace('+', ''),
                "sms": message_text,
                "csms_id": str(timezone.now().timestamp()).replace('.', '')[:15],
            }
            resp = requests.post(url, json=payload, timeout=8)
            resp_data = resp.json() if resp.headers.get('content-type', '').startswith('application/json') else {"text": resp.text}
            is_ok = resp.status_code in [200, 201] and resp_data.get('status') in ['SUCCESS', 'Success', 200, '200']
            return {
                "status": "DELIVERED" if is_ok else "FAILED",
                "response": resp_data,
                "error": "" if is_ok else str(resp_data),
            }

        elif provider == 'GREENWEB':
            # Greenweb Bangladesh SMS Gateway
            url = gateway_config.api_url or "https://api.greenweb.com.bd/api.php"
            params = {
                "token": api_key,
                "to": cleaned_phone.replace('+', ''),
                "message": message_text,
            }
            resp = requests.get(url, params=params, timeout=8)
            is_ok = resp.status_code == 200 and "Ok" in resp.text
            return {
                "status": "DELIVERED" if is_ok else "FAILED",
                "response": {"raw_response": resp.text},
                "error": "" if is_ok else resp.text,
            }

        elif provider == 'BULK_SMS_BD':
            # BulkSMS BD Gateway
            url = gateway_config.api_url or "http://bulksmsbd.net/api/smsapi"
            params = {
                "api_key": api_key,
                "senderid": sender_id,
                "number": cleaned_phone.replace('+', ''),
                "message": message_text,
            }
            resp = requests.get(url, params=params, timeout=8)
            return {
                "status": "DELIVERED" if resp.status_code == 200 else "FAILED",
                "response": {"raw": resp.text},
                "error": "" if resp.status_code == 200 else f"HTTP {resp.status_code}: {resp.text}",
            }

        elif provider == 'TWILIO':
            # Twilio Global SMS
            account_sid = api_key
            auth_token = gateway_config.api_secret_or_token
            url = f"https://api.twilio.com/2010-04-01/Accounts/{account_sid}/Messages.json"
            data = {
                "From": sender_id,
                "To": cleaned_phone,
                "Body": message_text,
            }
            resp = requests.post(url, data=data, auth=(account_sid, auth_token), timeout=8)
            resp_data = resp.json() if resp.status_code in [200, 201] else {"error": resp.text}
            is_ok = resp.status_code in [200, 201]
            return {
                "status": "DELIVERED" if is_ok else "FAILED",
                "response": resp_data,
                "error": "" if is_ok else resp.text,
            }

        else:
            # Custom Generic REST Webhook
            url = gateway_config.api_url
            if not url:
                return {"status": "SIMULATED", "response": {"note": "No API URL specified"}}
            payload = {
                "api_key": api_key,
                "sender": sender_id,
                "recipient": cleaned_phone,
                "message": message_text,
            }
            resp = requests.post(url, json=payload, timeout=8)
            return {
                "status": "DELIVERED" if resp.status_code in [200, 201] else "FAILED",
                "response": {"status_code": resp.status_code, "text": resp.text[:200]},
                "error": "" if resp.status_code in [200, 201] else f"HTTP {resp.status_code}",
            }

    except Exception as e:
        logger.error(f"[SMS Error] {str(e)}")
        return {"status": "FAILED", "error": str(e), "response": {}}


def send_whatsapp_via_provider(gateway_config, phone_number, message_text, template_name=None, template_lang="en_US", template_params=None):
    """
    Dispatches WhatsApp message through Meta WhatsApp Business Cloud API.
    Supports both template messages (required outside 24h session window) and freeform text messages.
    """
    if not phone_number:
        return {"status": "FAILED", "error": "No recipient phone number provided", "response": {}}

    cleaned_phone = re.sub(r'[^\d]', '', str(phone_number))
    if cleaned_phone.startswith('01') and len(cleaned_phone) == 11:
        cleaned_phone = '88' + cleaned_phone
    elif cleaned_phone.startswith('8801') and len(cleaned_phone) == 13:
        cleaned_phone = cleaned_phone

    if len(cleaned_phone) < 10:
        return {"status": "FAILED", "error": f"Invalid recipient phone number: '{phone_number}'", "response": {}}

    if not gateway_config or not gateway_config.is_active or not gateway_config.api_secret_or_token:
        logger.info(f"[WHATSAPP SIMULATED] To: {cleaned_phone} | Msg: {message_text[:80]}")
        return {
            "status": "SIMULATED",
            "provider": "WHATSAPP_META",
            "response": {"note": "Simulated WhatsApp dispatch in development", "phone": cleaned_phone},
        }

    phone_number_id = (gateway_config.api_key or gateway_config.sender_id_or_phone or "").strip()
    access_token = (gateway_config.api_secret_or_token or "").strip()
    if access_token.startswith("Bearer "):
        access_token = access_token.replace("Bearer ", "", 1).strip()

    # Meta Phone Number ID validation check
    if phone_number_id.startswith('01') or (len(phone_number_id) <= 11 and not phone_number_id.startswith('10')):
        logger.warning(f"[WhatsApp Notice] phone_number_id '{phone_number_id}' looks like a phone number rather than a Meta Phone Number ID.")

    url = f"https://graph.facebook.com/v18.0/{phone_number_id}/messages"

    try:
        import requests
        headers = {
            "Authorization": f"Bearer {access_token}",
            "Content-Type": "application/json",
        }

        # If template_name is specified, use Meta Template schema
        if template_name:
            template_obj = {
                "name": template_name,
                "language": {"code": template_lang or "en_US"}
            }
            if template_params and isinstance(template_params, (list, tuple)):
                template_obj["components"] = [
                    {
                        "type": "body",
                        "parameters": [
                            {"type": "text", "text": str(p)} for p in template_params
                        ]
                    }
                ]
            payload = {
                "messaging_product": "whatsapp",
                "recipient_type": "individual",
                "to": cleaned_phone,
                "type": "template",
                "template": template_obj
            }
        else:
            payload = {
                "messaging_product": "whatsapp",
                "recipient_type": "individual",
                "to": cleaned_phone,
                "type": "text",
                "text": {"preview_url": True, "body": message_text},
            }

        resp = requests.post(url, headers=headers, json=payload, timeout=10)
        resp_data = resp.json() if resp.headers.get('content-type', '').startswith('application/json') else {"text": resp.text}
        is_ok = resp.status_code in [200, 201] and "messages" in resp_data
        
        err_msg = ""
        if not is_ok:
            if isinstance(resp_data, dict) and "error" in resp_data:
                err_meta = resp_data["error"]
                code = err_meta.get("code")
                msg = err_meta.get("message", "")
                
                if code == 131030 or "Recipient phone number not in allowed list" in msg:
                    err_msg = f"Meta Sandbox Error (#131030): Recipient '{cleaned_phone}' is not in your Meta WhatsApp Test Allowed list. In developers.facebook.com > WhatsApp > API Setup > 'To' dropdown, click 'Manage phone number list' to add and verify this number with OTP."
                elif code == 190:
                    err_msg = "Meta Error (#190): Access Token expired or invalid. Please generate a new Temporary/Permanent Access Token in Meta Developer Portal."
                elif code == 100 and "does not exist" in msg:
                    err_msg = f"Meta Error (#100): Phone Number ID '{phone_number_id}' is invalid. Please enter the 15-digit Meta 'Phone Number ID' from developers.facebook.com WhatsApp API Setup."
                else:
                    err_msg = f"Meta WhatsApp Error (#{code}): {msg}"
            else:
                err_msg = str(resp_data)

        return {
            "status": "DELIVERED" if is_ok else "FAILED",
            "response": resp_data,
            "error": err_msg,
        }
    except Exception as e:
        logger.error(f"[WhatsApp Error] {str(e)}")
        return {"status": "FAILED", "error": str(e), "response": {}}


def send_email_via_provider(gateway_config, recipient_email, subject, message_text, html_message=None):
    """
    Dispatches SMTP Email through configured gateway or default Django SMTP backend
    with optional responsive HTML body.
    """
    if not recipient_email:
        return {"status": "FAILED", "error": "No recipient email provided", "response": {}}

    if not gateway_config or not gateway_config.is_active:
        logger.info(f"[EMAIL SIMULATED] To: {recipient_email} | Subject: {subject}")
        return {
            "status": "SIMULATED",
            "provider": "SMTP_CUSTOM",
            "response": {"note": "Simulated Email dispatch in development", "recipient": recipient_email, "has_html": bool(html_message)},
        }

    try:
        if gateway_config.api_url and gateway_config.api_key:
            # Custom SMTP server
            backend = EmailBackend(
                host=gateway_config.api_url,
                port=gateway_config.port or 587,
                username=gateway_config.api_key,
                password=gateway_config.api_secret_or_token,
                use_tls=gateway_config.use_tls_ssl,
                timeout=10,
            )
            from_email = gateway_config.sender_id_or_phone or gateway_config.api_key
            connection = backend
        else:
            from_email = getattr(settings, 'DEFAULT_FROM_EMAIL', 'no-reply@sprnote.com')
            connection = None

        msg = EmailMultiAlternatives(
            subject=subject or "SPR Note Notification",
            body=message_text or "",
            from_email=from_email,
            to=[recipient_email],
            connection=connection,
        )
        if html_message:
            msg.attach_alternative(html_message, "text/html")
        msg.send(fail_silently=False)
        return {
            "status": "DELIVERED",
            "response": {"from": from_email, "to": recipient_email},
            "error": "",
        }
    except Exception as e:
        logger.error(f"[Email Error] {str(e)}")
        return {"status": "FAILED", "error": str(e), "response": {}}


def send_telegram_via_provider(gateway_config, recipient_chat_id, message_text, title=None, parse_mode="HTML"):
    """
    Dispatches notifications to Telegram Channel, Group, or Direct Chat via Telegram Bot API.
    """
    if not message_text:
        return {"status": "FAILED", "error": "Message body is required", "response": {}}

    if not gateway_config or not gateway_config.is_active:
        logger.info(f"[TELEGRAM SIMULATED] Chat: {recipient_chat_id} | Msg: {message_text[:80]}")
        return {
            "status": "SIMULATED",
            "provider": "TELEGRAM_BOT",
            "response": {"note": "Simulated Telegram dispatch in development", "chat_id": recipient_chat_id},
        }

    bot_token = (gateway_config.api_secret_or_token or gateway_config.api_key or "").strip()
    if not bot_token:
        return {"status": "FAILED", "error": "Telegram Bot Token is missing in gateway configuration.", "response": {}}

    # Determine target chat: recipient_chat_id or gateway default channel/group
    target_chat = (
        recipient_chat_id or 
        gateway_config.sender_id_or_phone or 
        (gateway_config.extra_headers_or_params.get('default_chat_id') if isinstance(gateway_config.extra_headers_or_params, dict) else None)
    )

    if not target_chat:
        return {
            "status": "FAILED",
            "error": "No Telegram Chat ID, Channel Username (@channel_name), or Group ID provided.",
            "response": {}
        }

    # Format content with optional bold title
    if title and str(title).strip():
        formatted_text = f"<b>{title.strip()}</b>\n\n{message_text}"
    else:
        formatted_text = message_text

    url = f"https://api.telegram.org/bot{bot_token}/sendMessage"
    payload = {
        "chat_id": str(target_chat).strip(),
        "text": formatted_text,
        "parse_mode": parse_mode,
        "disable_web_page_preview": False
    }

    try:
        import requests
        resp = requests.post(url, json=payload, timeout=10)
        resp_data = resp.json() if resp.headers.get('content-type', '').startswith('application/json') else {"text": resp.text}

        if resp.status_code == 200 and resp_data.get("ok"):
            return {
                "status": "DELIVERED",
                "response": resp_data.get("result", {}),
                "error": "",
            }

        # If HTML parse error occurred, retry once as plain text
        if resp_data.get("error_code") == 400 and "can't parse entities" in resp_data.get("description", "").lower():
            payload.pop("parse_mode", None)
            plain_resp = requests.post(url, json=payload, timeout=10)
            plain_data = plain_resp.json() if plain_resp.headers.get('content-type', '').startswith('application/json') else {"text": plain_resp.text}
            if plain_resp.status_code == 200 and plain_data.get("ok"):
                return {
                    "status": "DELIVERED",
                    "response": plain_data.get("result", {}),
                    "error": "",
                }

        # Format user-friendly error message
        err_code = resp_data.get("error_code")
        err_desc = resp_data.get("description", "")
        if err_code == 401:
            err_msg = "Telegram Error (401 Unauthorized): Invalid Bot Token. Please check the token provided by @BotFather."
        elif err_code == 400 and "chat not found" in err_desc.lower():
            err_msg = f"Telegram Error (400 Chat Not Found): Could not find chat '{target_chat}'. For channels/groups, verify the username and ensure the Bot has been added as an Administrator."
        elif err_code == 403:
            err_msg = f"Telegram Error (403 Forbidden): Bot was blocked by user or lacks permission to post in channel '{target_chat}'."
        else:
            err_msg = f"Telegram Error ({err_code}): {err_desc}"

        return {
            "status": "FAILED",
            "response": resp_data,
            "error": err_msg,
        }

    except Exception as e:
        logger.error(f"[Telegram Error] {str(e)}")
        return {"status": "FAILED", "error": str(e), "response": {}}


# ==============================================================================
# LIVE GATEWAY PING & BALANCE INQUIRY
# ==============================================================================

def ping_gateway(gateway_config, test_target=None):
    """
    Sends a test ping to verify credentials and connectivity.
    Updates last_ping_status and last_ping_at on the gateway record.
    """
    if not gateway_config:
        return {"status": "FAILED", "message": "Gateway configuration missing"}

    test_msg = f"SPR Note Ping Test on {timezone.now().strftime('%Y-%m-%d %H:%M:%S')}"
    res = {"status": "UNTESTED"}

    if gateway_config.gateway_type == 'SMS':
        target = test_target or gateway_config.sender_id_or_phone or "01700000000"
        res = send_sms_via_provider(gateway_config, target, test_msg)
    elif gateway_config.gateway_type == 'WHATSAPP':
        target = test_target or "01700000000"
        # Meta WhatsApp requires a pre-approved template ('hello_world') to initiate outbound messages
        res = send_whatsapp_via_provider(gateway_config, target, test_msg, template_name="hello_world")
        if res.get("status") == "FAILED" and "template" in str(res.get("error", "")):
            res = send_whatsapp_via_provider(gateway_config, target, test_msg)
    elif gateway_config.gateway_type == 'SMTP_EMAIL':
        target = test_target or "test@example.com"
        res = send_email_via_provider(gateway_config, target, "Ping Test", test_msg)
    elif gateway_config.gateway_type == 'TELEGRAM':
        bot_token = (gateway_config.api_secret_or_token or gateway_config.api_key or "").strip()
        if not bot_token:
            res = {"status": "FAILED", "error": "Telegram Bot Token is not configured."}
        else:
            import requests
            try:
                # 1. Ping Telegram getMe
                get_me_url = f"https://api.telegram.org/bot{bot_token}/getMe"
                me_resp = requests.get(get_me_url, timeout=10)
                me_data = me_resp.json() if me_resp.headers.get('content-type', '').startswith('application/json') else {"text": me_resp.text}
                
                if me_resp.status_code == 200 and me_data.get("ok"):
                    bot_info = me_data.get("result", {})
                    # If target provided, also attempt sending ping message
                    if test_target or gateway_config.sender_id_or_phone:
                        res = send_telegram_via_provider(gateway_config, test_target, test_msg, title="SPR Note Bot Ping")
                    else:
                        res = {
                            "status": "DELIVERED",
                            "response": {
                                "bot_id": bot_info.get("id"),
                                "bot_name": bot_info.get("first_name"),
                                "username": f"@{bot_info.get('username')}",
                                "can_join_groups": bot_info.get("can_join_groups"),
                                "can_read_all_group_messages": bot_info.get("can_read_all_group_messages"),
                            },
                            "error": ""
                        }
                else:
                    res = {
                        "status": "FAILED",
                        "error": f"Telegram Bot Ping Failed: {me_data.get('description', 'Unauthorized')}",
                        "response": me_data
                    }
            except Exception as e:
                res = {"status": "FAILED", "error": str(e), "response": {}}
    else:
        res = {"status": "SIMULATED", "response": {"note": "Gateway ping simulated"}}

    status_str = "SUCCESS" if res.get("status") in ["DELIVERED", "SIMULATED", "SENT"] else "FAILED"
    gateway_config.last_ping_status = status_str
    gateway_config.last_ping_at = timezone.now()
    gateway_config.save(update_fields=['last_ping_status', 'last_ping_at'])

    return {
        "status": status_str,
        "detail": res.get("response", {}),
        "error": res.get("error", ""),
        "timestamp": gateway_config.last_ping_at.isoformat(),
    }


def fetch_gateway_balance(gateway_config):
    """
    Queries live SMS / provider balance.
    """
    if not gateway_config or gateway_config.gateway_type != 'SMS' or not gateway_config.is_active:
        return {"balance": gateway_config.balance_cache if gateway_config else 0.00, "status": "CACHED"}

    try:
        import requests
        provider = gateway_config.provider_name
        api_key = gateway_config.api_key

        if provider == 'GREENWEB':
            url = "https://api.greenweb.com.bd/greb_sms_balance.php"
            resp = requests.get(url, params={"token": api_key}, timeout=5)
            if resp.status_code == 200:
                match = re.search(r'[\d\.]+', resp.text)
                if match:
                    bal = Decimal(match.group(0))
                    gateway_config.balance_cache = bal
                    gateway_config.save(update_fields=['balance_cache'])
                    return {"balance": float(bal), "currency": "BDT", "status": "LIVE"}

        elif provider == 'SSL_WIRELESS':
            # Simulated or actual SSL balance endpoint
            return {"balance": float(gateway_config.balance_cache or 500.00), "currency": "BDT", "status": "ESTIMATED"}

    except Exception as e:
        logger.error(f"[Balance Fetch Error] {str(e)}")

    return {"balance": float(gateway_config.balance_cache or 0.00), "currency": "BDT", "status": "CACHED"}


# ==============================================================================
# UNIFIED MULTI-CHANNEL DISPATCH ENGINE
# ==============================================================================

def dispatch_notification(
    institution,
    event_type,
    recipient_user=None,
    recipient_identifier=None,
    dynamic_context=None,
    forced_channels=None,
    custom_message=None,
    custom_title=None,
    action_url="",
    notification_type="INFO",
    template_obj=None,
    channel_overrides=None,
    language=None,
):
    """
    Central Multi-Channel Notification Dispatcher.
    Supports template_obj, per-channel overrides, DocLab-parity merge tags,
    branded HTML email rendering, and immutable NotificationDispatchLog auditing.
    """
    from django.db.models import Q
    from core.models import (
        NotificationTriggerRule,
        NotificationTemplate,
        NotificationGatewayConfig,
        InAppNotification,
        NotificationDispatchLog
    )

    if not institution:
        logger.warning("[dispatch_notification] Missing institution, skipping.")
        return {"status": "skipped", "reason": "No institution specified"}

    context = dict(dynamic_context or {})
    context.setdefault("institution_name", getattr(institution, 'name', 'SPR Note'))
    context.setdefault("date", timezone.now().strftime("%Y-%m-%d"))
    context.setdefault("time", timezone.now().strftime("%I:%M %p"))

    # 1. Determine active channels & trigger rule gating
    channels = list(forced_channels) if forced_channels else []
    trigger_rule = NotificationTriggerRule.objects.select_related('template').filter(
        institution=institution,
        event_type=event_type,
    ).first()

    if not forced_channels:
        if trigger_rule:
            if not trigger_rule.is_enabled:
                return {"status": "skipped", "reason": "Trigger rule is disabled"}
            channels = list(trigger_rule.channels or [])
        else:
            # Default fallback channel when no trigger rule is configured yet
            channels = ['IN_APP']

    if not channels:
        return {"status": "skipped", "reason": "No active channels for event trigger"}

    # 2. Resolve Subject, Message Body & Channel Overrides
    # Hierarchy: explicit template_obj -> trigger_rule.template -> tenant template -> Super Admin global default
    template = template_obj
    if not template:
        if trigger_rule and trigger_rule.template:
            template = trigger_rule.template
        else:
            template = NotificationTemplate.objects.filter(
                institution=institution,
                event_type=event_type,
                is_global_default=False,
            ).order_by('-updated_at').first()
        if not template:
            template = NotificationTemplate.objects.filter(
                Q(is_global_default=True) | Q(institution__isnull=True),
                event_type=event_type,
            ).order_by('-updated_at').first()

    # Enforce Template Studio as Single Source of Truth (no hardcoded fallback body for automated events)
    if not template and not custom_message:
        logger.warning(f"[dispatch_notification] No template configured for event '{event_type}' (inst={institution.id}).")
        NotificationDispatchLog.objects.create(
            institution=institution,
            channel='IN_APP',
            event_type=event_type,
            recipient_identifier=str(recipient_identifier or getattr(recipient_user, 'phone_number', '') or getattr(recipient_user, 'email', '') or 'System'),
            recipient_user=recipient_user,
            message_title=custom_title or event_type,
            message_body='',
            status='FAILED',
            error_reason='No tenant or global default template configured in Template Studio for this event.',
        )
        return {"status": "skipped", "reason": "No template configured for event"}

    from core.notifications_engine.localization import (
        normalize_template_locale,
        resolve_template_localized_content,
    )

    target_lang = normalize_template_locale(
        language or context.get("language") or getattr(recipient_user, "preferred_language", None) or "en"
    )
    localized_tpl = resolve_template_localized_content(template, language=target_lang)

    raw_subject = custom_title or localized_tpl["subject"] or f"Notice from {context.get('institution_name')}"
    raw_body = custom_message or localized_tpl["body"] or "You have a new update."
    effective_overrides = dict(localized_tpl["channel_overrides"])
    if isinstance(channel_overrides, dict):
        for k, v in channel_overrides.items():
            if isinstance(v, str) and v.strip():
                effective_overrides[str(k)] = v

    resolved_title = render_template_text(raw_subject, context)
    resolved_body = render_template_text(raw_body, context)

    def resolve_channel_text(ch_key: str, default_text: str) -> str:
        override_val = effective_overrides.get(ch_key) or effective_overrides.get(ch_key.lower())
        if override_val and str(override_val).strip():
            return render_template_text(str(override_val), context)
        return default_text

    # Determine recipient phone and email
    target_phone = recipient_identifier or context.get("guardian_phone") or context.get("staff_phone")
    target_email = context.get("guardian_email") or context.get("recipient_email")

    if recipient_user:
        target_phone = target_phone or getattr(recipient_user, 'phone_number', None)
        target_email = target_email or getattr(recipient_user, 'email', None)

    # 3. Load Gateways for Institution
    gateways = {
        gw.gateway_type: gw 
        for gw in NotificationGatewayConfig.objects.filter(institution=institution, is_active=True)
    }

    results = {}

    # Helper to resolve a guaranteed non-null recipient identifier
    def resolve_safe_identifier(user, fallback_value=""):
        if fallback_value and str(fallback_value).strip():
            return str(fallback_value).strip()
        if user:
            phone = getattr(user, 'phone_number', None)
            if phone and str(phone).strip():
                return str(phone).strip()
            email = getattr(user, 'email', None)
            if email and str(email).strip():
                return str(email).strip()
            name = getattr(user, 'name', None)
            if name and str(name).strip():
                return str(name).strip()
            return f"User #{user.id}"
        return "Unknown Recipient"

    # --- CHANNEL A: IN-APP NOTIFICATION ---
    if 'IN_APP' in channels:
        in_app_body = resolve_channel_text('IN_APP', resolved_body)
        if recipient_user:
            in_app_obj = InAppNotification.objects.create(
                institution=institution,
                recipient=recipient_user,
                title=resolved_title,
                message=in_app_body,
                notification_type=notification_type,
                action_url=action_url or context.get('action_url', '')
            )
            NotificationDispatchLog.objects.create(
                institution=institution,
                channel='IN_APP',
                event_type=event_type,
                recipient_identifier=resolve_safe_identifier(recipient_user, recipient_identifier),
                recipient_user=recipient_user,
                message_title=resolved_title,
                message_body=in_app_body,
                status='DELIVERED',
                provider_response={"in_app_id": str(in_app_obj.id)}
            )
            results['IN_APP'] = {"status": "DELIVERED", "id": str(in_app_obj.id)}
        else:
            results['IN_APP'] = {"status": "SKIPPED", "reason": "No recipient user"}

    # --- CHANNEL B: SMS GATEWAY ---
    if 'SMS' in channels and target_phone:
        sms_body = resolve_channel_text('SMS', resolved_body)
        sms_gw = gateways.get('SMS')
        sms_res = send_sms_via_provider(sms_gw, target_phone, sms_body)
        NotificationDispatchLog.objects.create(
            institution=institution,
            channel='SMS',
            event_type=event_type,
            recipient_identifier=resolve_safe_identifier(recipient_user, target_phone or recipient_identifier),
            recipient_user=recipient_user,
            message_title=resolved_title,
            message_body=sms_body,
            status=sms_res.get('status', 'SENT'),
            provider_response=sms_res.get('response', {}),
            error_reason=sms_res.get('error', '')
        )
        results['SMS'] = sms_res

    # --- CHANNEL C: WHATSAPP CLOUD API ---
    if 'WHATSAPP' in channels and target_phone:
        wa_body = resolve_channel_text('WHATSAPP', resolved_body)
        wa_gw = gateways.get('WHATSAPP')
        wa_tpl = wa_gw.extra_headers_or_params.get('template_name') if wa_gw and isinstance(wa_gw.extra_headers_or_params, dict) else None
        wa_lang = wa_gw.extra_headers_or_params.get('template_lang', 'en_US') if wa_gw and isinstance(wa_gw.extra_headers_or_params, dict) else 'en_US'
        wa_params = [recipient_user.name if recipient_user and recipient_user.name else "Member", wa_body] if wa_tpl and wa_tpl != "hello_world" else None

        wa_res = send_whatsapp_via_provider(
            wa_gw, 
            target_phone, 
            wa_body,
            template_name=wa_tpl,
            template_lang=wa_lang,
            template_params=wa_params
        )
        NotificationDispatchLog.objects.create(
            institution=institution,
            channel='WHATSAPP',
            event_type=event_type,
            recipient_identifier=resolve_safe_identifier(recipient_user, target_phone or recipient_identifier),
            recipient_user=recipient_user,
            message_title=resolved_title,
            message_body=wa_body,
            status=wa_res.get('status', 'SENT'),
            provider_response=wa_res.get('response', {}),
            error_reason=wa_res.get('error', '')
        )
        results['WHATSAPP'] = wa_res

    # --- CHANNEL D: SMTP EMAIL ---
    if 'EMAIL' in channels and target_email:
        email_body = resolve_channel_text('EMAIL', resolved_body)
        email_html = build_branded_email_html(
            institution=institution,
            subject=resolved_title,
            body_text=email_body,
            action_url=action_url or context.get('action_url', ''),
            notification_type=notification_type,
        )
        email_gw = gateways.get('SMTP_EMAIL')
        email_res = send_email_via_provider(email_gw, target_email, resolved_title, email_body, html_message=email_html)
        NotificationDispatchLog.objects.create(
            institution=institution,
            channel='EMAIL',
            event_type=event_type,
            recipient_identifier=resolve_safe_identifier(recipient_user, target_email or recipient_identifier),
            recipient_user=recipient_user,
            message_title=resolved_title,
            message_body=email_body,
            status=email_res.get('status', 'SENT'),
            provider_response=email_res.get('response', {}),
            error_reason=email_res.get('error', '')
        )
        results['EMAIL'] = email_res

    # --- CHANNEL E: TELEGRAM BOT & CHANNELS ---
    if 'TELEGRAM' in channels:
        tg_body = resolve_channel_text('TELEGRAM', resolved_body)
        tg_gw = gateways.get('TELEGRAM')
        tg_target = (
            recipient_identifier if (recipient_identifier and (str(recipient_identifier).startswith('@') or str(recipient_identifier).startswith('-') or str(recipient_identifier).isdigit()))
            else (getattr(recipient_user, 'telegram_chat_id', None) if recipient_user else None)
        )
        tg_res = send_telegram_via_provider(tg_gw, tg_target, tg_body, title=resolved_title)
        NotificationDispatchLog.objects.create(
            institution=institution,
            channel='TELEGRAM',
            event_type=event_type,
            recipient_identifier=resolve_safe_identifier(recipient_user, tg_target or (tg_gw.sender_id_or_phone if tg_gw else '') or recipient_identifier),
            recipient_user=recipient_user,
            message_title=resolved_title,
            message_body=tg_body,
            status=tg_res.get('status', 'SENT'),
            provider_response=tg_res.get('response', {}),
            error_reason=tg_res.get('error', '')
        )
        results['TELEGRAM'] = tg_res

    return {
        "status": "COMPLETED",
        "event_type": event_type,
        "dispatched_channels": results,
        "resolved_title": resolved_title,
        "resolved_body": resolved_body
    }


# ==============================================================================
# LEGACY COMPATIBILITY HELPERS
# ==============================================================================

def send_fcm_notification(device_tokens, title, body, data=None):
    """
    Triggers FCM Push Notifications for target device tokens.
    """
    if not device_tokens:
        return {"status": "skipped", "reason": "No device tokens provided"}

    try:
        from firebase_admin import messaging  # type: ignore
        message = messaging.MulticastMessage(
            notification=messaging.Notification(title=title, body=body),
            data=data or {},
            tokens=list(device_tokens),
        )
        response = messaging.send_multicast(message)
        return {
            "status": "success",
            "success_count": response.success_count,
            "failure_count": response.failure_count
        }
    except ImportError:
        logger.info(f"[FCM SIMULATION] Title: {title} | Body: {body}")
        return {"status": "simulated", "title": title, "body": body}
    except Exception as e:
        logger.error(f"Error sending FCM notification: {str(e)}")
        return {"status": "error", "message": str(e)}


def send_sms_notification(phone_number, message_text):
    """Legacy SMS trigger."""
    return send_sms_via_provider(None, phone_number, message_text)


def notify_student_attendance(student, status_val, date_val, time_val=None):
    """
    Dispatches automated attendance alert to guardian on absence or late arrival.
    """
    try:
        if not student:
            return

        institution = getattr(student, 'institution', None)
        if not institution:
            return

        status_str = str(status_val).upper()
        if status_str not in ['ABSENT', 'LATE']:
            return

        event_type = "STUDENT_ABSENT" if status_str == "ABSENT" else "STUDENT_LATE"
        guardian_name, guardian_phone, guardian_user = get_student_guardian_info(student)

        student_name = getattr(student, 'name_en', None) or getattr(student, 'name_bn', None) or getattr(student, 'name', 'Student')
        class_obj = getattr(student, 'student_class', None)
        class_name = class_obj.name if class_obj else 'General'

        context = {
            "student_name": student_name,
            "roll_number": str(getattr(student, 'roll_number', '') or '--'),
            "class_name": class_name,
            "guardian_name": guardian_name,
            "date": str(date_val),
            "time": str(time_val or timezone.now().strftime("%I:%M %p")),
            "institution_name": getattr(institution, 'name', 'SPR Note'),
            "action_url": f"/attendance/students?student_id={student.id}&date={date_val}",
        }

        dispatch_notification(
            institution=institution,
            event_type=event_type,
            recipient_user=guardian_user,
            recipient_identifier=guardian_phone,
            dynamic_context=context,
            notification_type="WARNING" if event_type == "STUDENT_ABSENT" else "INFO",
            action_url=context["action_url"]
        )
    except Exception as e:
        logger.error(f"Error in notify_student_attendance: {str(e)}")


def _resolve_role_recipients(institution, target_role, student=None):
    """
    Resolves concrete (user, phone, email, display_name) recipient targets
    based on Trigger Rule target_recipient_role across Student, Guardian, Teacher, Staff, Admin.
    """
    from core.models import StaffProfile, TeacherAssignment, User
    from django.db.models import Q

    targets = []
    seen_keys = set()

    def _add_target(user_obj=None, phone="", email="", display_name=""):
        clean_phone = (phone or (getattr(user_obj, "phone_number", "") if user_obj else "") or "").strip()
        clean_email = (email or (getattr(user_obj, "email", "") if user_obj else "") or "").strip()
        uid = getattr(user_obj, "id", None) if (user_obj and getattr(user_obj, "is_active", True)) else None
        if not uid and not clean_phone and not clean_email:
            return
        dedup_key = f"u:{uid}" if uid else f"p:{clean_phone}|e:{clean_email}"
        if dedup_key in seen_keys:
            return
        seen_keys.add(dedup_key)
        targets.append({
            "user": user_obj if uid else None,
            "phone": clean_phone or None,
            "email": clean_email or None,
            "name": display_name or (getattr(user_obj, "name", "") if user_obj else "") or "Recipient",
        })

    role = str(target_role or "GUARDIAN").upper().strip()

    if role == "STUDENT" and student:
        stu_user = getattr(student, "user", None)
        _, g_phone, _ = get_student_guardian_info(student)
        _add_target(
            user_obj=stu_user,
            phone=(getattr(stu_user, "phone_number", "") if stu_user else "") or g_phone or "",
            email=getattr(student, "email", "") or (getattr(stu_user, "email", "") if stu_user else ""),
            display_name=getattr(student, "name_en", None) or getattr(student, "name", "Student"),
        )
    elif role == "TEACHER" and student:
        target_cls = getattr(student, "student_class", None)
        target_sec = getattr(student, "section", None)
        target_grp = getattr(student, "student_group", None)
        if target_cls and getattr(target_cls, "class_teacher", None):
            _add_target(user_obj=target_cls.class_teacher)
        if target_sec and getattr(target_sec, "class_teacher", None):
            _add_target(user_obj=getattr(target_sec.class_teacher, "user", None))
        if target_grp and getattr(target_grp, "mentor_teacher", None):
            _add_target(user_obj=target_grp.mentor_teacher)
        if target_cls:
            for a in TeacherAssignment.objects.select_related("teacher__user").filter(
                teacher__institution=institution, assigned_class=target_cls, is_active=True
            ):
                _add_target(user_obj=getattr(a.teacher, "user", None) if a.teacher else None)
    elif role in ("STAFF", "ADMIN"):
        if role == "ADMIN":
            admin_users = User.objects.filter(
                Q(institution=institution) | Q(user_memberships__institution=institution),
                is_active=True,
                is_staff=True,
            ).distinct()[:15]
            for u in admin_users:
                _add_target(user_obj=u)
        else:
            for sp in StaffProfile.objects.select_related("user").filter(
                institution=institution, is_active=True
            )[:25]:
                _add_target(
                    user_obj=sp.user,
                    phone=getattr(sp, "emergency_contact", "") or "",
                    display_name=getattr(sp, "name_en", None) or "",
                )
    else:
        # Default / GUARDIAN
        if student:
            g_name, g_phone, g_user = get_student_guardian_info(student)
            g_detail = getattr(student, "guardian_detail", None)
            g_email = (getattr(g_detail, "primary_guardian_email", "") if g_detail else "") or (
                getattr(g_user, "email", "") if g_user else ""
            )
            _add_target(user_obj=g_user, phone=g_phone or "", email=g_email, display_name=g_name)
            if hasattr(student, "guardians"):
                for gp in student.guardians.select_related("user").filter(is_active=True, is_deleted=False):
                    _add_target(
                        user_obj=getattr(gp, "user", None),
                        phone=g_phone or "",
                        display_name=getattr(gp, "name_en", "") or g_name,
                    )

    return targets


def notify_new_admission(student):
    """
    Live trigger handler for NEW_ADMISSION.
    Builds rich DocLab ERP context, honors Trigger Rules (enabled, target role, channels, template),
    and dispatches admission confirmation notifications.
    """
    try:
        from core.models import NotificationTriggerRule

        if not student:
            return

        institution = getattr(student, 'institution', None)
        if not institution:
            return

        trigger_rule = NotificationTriggerRule.objects.select_related("template").filter(
            institution=institution,
            event_type="NEW_ADMISSION",
        ).first()
        if trigger_rule and not trigger_rule.is_enabled:
            return

        base_context = build_erp_notification_context(
            institution=institution,
            student=student,
            extra_context={"action_url": f"/students?id={student.id}"},
        )
        target_role = trigger_rule.target_recipient_role if trigger_rule else "GUARDIAN"
        configured_channels = (
            list(trigger_rule.channels)
            if (trigger_rule and trigger_rule.channels)
            else ["IN_APP", "SMS", "EMAIL"]
        )
        assigned_template = trigger_rule.template if trigger_rule else None

        recipients = _resolve_role_recipients(institution, target_role, student=student)
        if not recipients:
            guardian_name, guardian_phone, guardian_user = get_student_guardian_info(student)
            recipients = [{
                "user": guardian_user,
                "phone": guardian_phone,
                "email": base_context.get("guardian_email"),
                "name": guardian_name,
            }]

        for rec in recipients:
            rec_ctx = {
                **base_context,
                "guardian_name": rec.get("name") or base_context.get("guardian_name", "Guardian"),
                "guardian_phone": rec.get("phone") or base_context.get("guardian_phone", ""),
                "guardian_email": rec.get("email") or base_context.get("guardian_email", ""),
                "recipient_email": rec.get("email") or base_context.get("guardian_email", ""),
            }
            dispatch_notification(
                institution=institution,
                event_type="NEW_ADMISSION",
                recipient_user=rec.get("user"),
                recipient_identifier=rec.get("phone") or rec.get("email"),
                dynamic_context=rec_ctx,
                forced_channels=configured_channels,
                template_obj=assigned_template,
                notification_type="SUCCESS",
                action_url=base_context["action_url"],
            )
    except Exception as e:
        logger.error(f"Error in notify_new_admission: {str(e)}")


def notify_staff_leave_action(leave_request, action_status):
    """
    Dispatches staff leave decision notice to the applied staff member.
    """
    try:
        if not leave_request or not leave_request.staff:
            return

        staff = leave_request.staff
        institution = getattr(staff, 'institution', None)
        if not institution:
            return

        staff_user = getattr(staff, 'user', None)
        staff_phone = staff_user.phone_number if staff_user else None
        staff_name = (
            getattr(staff, 'name_en', None) or
            getattr(staff, 'name_bn', None) or
            (staff_user.get_full_name() if staff_user else 'Staff Member')
        )
        leave_type_display = leave_request.get_leave_type_display() if hasattr(leave_request, 'get_leave_type_display') else str(leave_request.leave_type)

        context = {
            "staff_name": staff_name,
            "leave_type": leave_type_display,
            "start_date": str(leave_request.start_date),
            "end_date": str(leave_request.end_date),
            "leave_status": str(action_status).upper(),
            "institution_name": getattr(institution, 'name', 'SPR Note'),
            "action_url": "/staff/leaves",
        }

        dispatch_notification(
            institution=institution,
            event_type="STAFF_LEAVE_ACTION",
            recipient_user=staff_user,
            recipient_identifier=staff_phone,
            dynamic_context=context,
            notification_type="SUCCESS" if str(action_status).upper() == 'APPROVED' else "WARNING",
            action_url=context["action_url"]
        )
    except Exception as e:
        logger.error(f"Error in notify_staff_leave_action: {str(e)}")


def _collect_daily_report_recipients(institution, report, student):
    """
    Resolve unique recipient accounts for Student, Class Teacher(s), and Guardian(s)
    associated with a Daily Progress Report.
    """
    from core.models import TeacherAssignment
    from django.db.models import Q

    student_user = getattr(student, "user", None) if student else None
    if student_user and not getattr(student_user, "is_active", True):
        student_user = None

    teacher_users = []
    seen_teacher_ids = set()

    def _add_teacher(u):
        if u and getattr(u, "is_active", True) and u.id not in seen_teacher_ids:
            seen_teacher_ids.add(u.id)
            teacher_users.append(u)

    target_class = getattr(report, "student_class", None) or (
        getattr(student, "student_class", None) if student else None
    )
    target_section = getattr(report, "section", None) or (
        getattr(student, "section", None) if student else None
    )
    target_group = getattr(student, "student_group", None) if student else None

    if target_class:
        _add_teacher(getattr(target_class, "class_teacher", None))
        assign_qs = TeacherAssignment.objects.select_related("teacher__user").filter(
            teacher__institution=institution,
            assigned_class=target_class,
            is_active=True,
        )
        if target_group:
            assign_qs = assign_qs.filter(
                Q(assigned_group=target_group) | Q(assigned_group__isnull=True)
            )
        for assignment in assign_qs:
            staff_prof = getattr(assignment, "teacher", None)
            _add_teacher(getattr(staff_prof, "user", None) if staff_prof else None)

    if target_section:
        sec_staff = getattr(target_section, "class_teacher", None)
        _add_teacher(getattr(sec_staff, "user", None) if sec_staff else None)

    if target_group:
        _add_teacher(getattr(target_group, "mentor_teacher", None))

    guardian_recipients = []
    seen_guardian_user_ids = set()
    primary_name, primary_phone, primary_user = get_student_guardian_info(student)

    if primary_user or primary_phone:
        if primary_user:
            seen_guardian_user_ids.add(primary_user.id)
        guardian_recipients.append({
            "user": primary_user,
            "phone": primary_phone,
            "name": primary_name or "Guardian",
        })

    if student and hasattr(student, "guardians"):
        extra_guardians = student.guardians.select_related("user").filter(
            is_active=True, is_deleted=False
        )
        for gp in extra_guardians:
            gu = getattr(gp, "user", None)
            if gu and getattr(gu, "is_active", True) and gu.id not in seen_guardian_user_ids:
                seen_guardian_user_ids.add(gu.id)
                g_name = getattr(gp, "name_en", None) or gu.get_full_name() or primary_name or "Guardian"
                g_phone = getattr(gu, "phone_number", None) or primary_phone
                guardian_recipients.append({
                    "user": gu,
                    "phone": g_phone,
                    "name": g_name,
                })

    return student_user, teacher_users, guardian_recipients


def notify_report_saved(report, action="CREATED"):
    """
    Triggered when a StudentDailyReport is created or updated ("Add to Record").
    Automatically dispatches notifications to:
      1. The Student account ID (`student.user`)
      2. The Student's Class Teacher account ID(s)
      3. Linked Guardian account ID(s) & contact channels
    """
    try:
        from core.models import NotificationTriggerRule

        student = getattr(report, "student", None)
        institution = getattr(student, "institution", None) or getattr(report, "institution", None)
        if not institution:
            dept = getattr(report, "department", None)
            cls = getattr(report, "student_class", None)
            institution = (
                getattr(dept, "institution", None)
                or (getattr(getattr(cls, "department", None), "institution", None) if cls else None)
            )

        if not institution:
            return

        notif_type = "SUCCESS" if action == "CREATED" else "INFO"
        action_verb = "recorded" if action == "CREATED" else "updated"
        base_context = build_erp_notification_context(
            institution=institution,
            student=student,
            report=report,
            extra_context={
                "action": action,
                "action_url": f"/student-reports?student_id={student.id}" if student else "/studies/progress-reports",
            },
        )
        student_display = base_context.get("student_name") or getattr(report, "student_name", "Student")
        session_display = base_context.get("session_name") or "Daily Progress"
        date_display = base_context.get("date") or ""
        pages_display = base_context.get("total_page", "0")
        mistakes_display = base_context.get("total_mistake", "0")
        stucks_display = base_context.get("total_stuck", "0")
        action_url = base_context["action_url"]

        student_user, teacher_users, guardian_recipients = _collect_daily_report_recipients(
            institution, report, student
        )

        # Resolve configured Trigger Rule (enabled status, target role, channels & assigned template)
        trigger_rule = NotificationTriggerRule.objects.select_related("template").filter(
            institution=institution,
            event_type="DAILY_REPORT_SAVED",
        ).first()
        if trigger_rule and not trigger_rule.is_enabled:
            return

        configured_channels = list(trigger_rule.channels) if (trigger_rule and trigger_rule.channels) else ["IN_APP"]
        assigned_template = trigger_rule.template if trigger_rule else None
        target_role = (trigger_rule.target_recipient_role if trigger_rule else "GUARDIAN") or "GUARDIAN"

        dispatched_user_ids = set()

        # 1. Notify Student Account ID (full configured channels when Student is primary target, otherwise In-App)
        if student_user and student_user.id not in dispatched_user_ids:
            dispatched_user_ids.add(student_user.id)
            stu_channels = list(configured_channels) if target_role == "STUDENT" else ["IN_APP"]
            dispatch_notification(
                institution=institution,
                event_type="DAILY_REPORT_SAVED",
                recipient_user=student_user,
                dynamic_context=base_context,
                forced_channels=stu_channels,
                template_obj=assigned_template if target_role == "STUDENT" else None,
                custom_title=None if target_role == "STUDENT" else f"Daily Progress {action_verb.title()} ({session_display})",
                custom_message=None if target_role == "STUDENT" else (
                    f"Assalamu Alaikum {student_display}, your {session_display} progress on {date_display} "
                    f"has been {action_verb} (Pages: {pages_display}, Mistakes: {mistakes_display}, Stuck: {stucks_display})."
                ),
                notification_type=notif_type,
                action_url=action_url,
            )

        # 2. Notify Class Teacher Account ID(s)
        for t_user in teacher_users:
            if t_user.id in dispatched_user_ids:
                continue
            dispatched_user_ids.add(t_user.id)
            t_name = getattr(t_user, "name", None) or t_user.get_full_name() or "Class Teacher"
            teacher_channels = list(configured_channels) if target_role == "TEACHER" else ["IN_APP"]
            dispatch_notification(
                institution=institution,
                event_type="DAILY_REPORT_SAVED",
                recipient_user=t_user,
                dynamic_context={**base_context, "teacher_name": t_name},
                forced_channels=teacher_channels,
                template_obj=assigned_template if target_role == "TEACHER" else None,
                custom_title=None if target_role == "TEACHER" else f"Class Progress Update: {student_display}",
                custom_message=None if target_role == "TEACHER" else (
                    f"{student_display}'s {session_display} report for {date_display} was {action_verb} "
                    f"(Pages: {pages_display}, Mistakes: {mistakes_display}, Stuck: {stucks_display})."
                ),
                notification_type=notif_type,
                action_url=action_url,
            )

        # 3. Notify Linked Guardian ID(s) across configured channels & assigned template
        for g_item in guardian_recipients:
            g_user = g_item.get("user")
            g_phone = g_item.get("phone")
            if g_user and g_user.id in dispatched_user_ids:
                continue
            if g_user:
                dispatched_user_ids.add(g_user.id)

            guardian_channels = list(configured_channels) if target_role == "GUARDIAN" else ["IN_APP"]
            if g_user and "IN_APP" not in guardian_channels:
                guardian_channels.insert(0, "IN_APP")

            g_context = {
                **base_context,
                "guardian_name": g_item.get("name") or base_context.get("guardian_name", "Guardian"),
                "guardian_phone": g_phone or base_context.get("guardian_phone", ""),
                "guardian_email": getattr(g_user, "email", "") if g_user else base_context.get("guardian_email", ""),
                "recipient_email": getattr(g_user, "email", "") if g_user else base_context.get("guardian_email", ""),
            }
            dispatch_notification(
                institution=institution,
                event_type="DAILY_REPORT_SAVED",
                recipient_user=g_user,
                recipient_identifier=g_phone,
                dynamic_context=g_context,
                forced_channels=guardian_channels,
                template_obj=assigned_template,
                notification_type=notif_type,
                action_url=action_url,
            )

        # 4. If Trigger Rule specifically targets STAFF or ADMIN, dispatch multi-channel alerts to them as well
        if target_role in ("STAFF", "ADMIN"):
            role_recipients = _resolve_role_recipients(institution, target_role, student=student)
            for rec in role_recipients:
                rec_user = rec.get("user")
                if rec_user and rec_user.id in dispatched_user_ids:
                    continue
                if rec_user:
                    dispatched_user_ids.add(rec_user.id)
                dispatch_notification(
                    institution=institution,
                    event_type="DAILY_REPORT_SAVED",
                    recipient_user=rec_user,
                    recipient_identifier=rec.get("phone") or rec.get("email"),
                    dynamic_context={
                        **base_context,
                        "recipient_email": rec.get("email") or "",
                    },
                    forced_channels=configured_channels,
                    template_obj=assigned_template,
                    notification_type=notif_type,
                    action_url=action_url,
                )
    except Exception as e:
        logger.error(f"Error in notify_report_saved: {str(e)}")
