"""
In-App Messaging (Communications) Phase 1 REST API
==================================================
Tenant-isolated, membership-guarded REST API for Direct Messages & Group Channels.
Supports idempotent message creation (client_temp_id), reply threading, read receipts,
pinning, unread counts, and lightweight cursor polling (?after=ISO_TIMESTAMP).
"""
import logging
from django.contrib.auth import get_user_model
from django.db.models import Count, Q
from django.utils import timezone
from django.utils.dateparse import parse_datetime
from rest_framework import serializers, status, viewsets
from rest_framework.decorators import action
from rest_framework.exceptions import PermissionDenied, ValidationError
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response

from core.models import ChatConversation, ChatMessage, ChatParticipant
from core.services import get_scoped_tenant_id, resolve_request_institution

logger = logging.getLogger(__name__)
User = get_user_model()


def _user_name(user) -> str:
    if not user:
        return 'User'
    full_name = getattr(user, 'get_full_name', lambda: '')()
    return (
        (full_name or '').strip()
        or getattr(user, 'name', '')
        or getattr(user, 'username', '')
        or getattr(user, 'email', '')
        or 'User'
    )


class ChatMessageSerializer(serializers.ModelSerializer):
    sender_name = serializers.SerializerMethodField()
    is_mine = serializers.SerializerMethodField()
    reply_preview = serializers.SerializerMethodField()

    class Meta:
        model = ChatMessage
        fields = [
            'id',
            'client_temp_id',
            'conversation',
            'sender',
            'sender_name',
            'is_mine',
            'reply_to',
            'reply_preview',
            'body',
            'message_type',
            'is_edited',
            'is_deleted',
            'created_at',
            'updated_at',
        ]
        read_only_fields = [
            'id',
            'conversation',
            'sender',
            'sender_name',
            'is_mine',
            'reply_preview',
            'is_edited',
            'is_deleted',
            'created_at',
            'updated_at',
        ]

    def get_sender_name(self, obj):
        return _user_name(obj.sender)

    def get_is_mine(self, obj):
        request = self.context.get('request')
        user = getattr(request, 'user', None)
        return bool(user and obj.sender_id == user.id)

    def get_reply_preview(self, obj):
        if not obj.reply_to_id or not obj.reply_to:
            return None
        return {
            'id': str(obj.reply_to_id),
            'sender_name': _user_name(obj.reply_to.sender),
            'body': '' if obj.reply_to.is_deleted else obj.reply_to.body[:120],
        }


class ChatConversationSerializer(serializers.ModelSerializer):
    display_title = serializers.SerializerMethodField()
    unread_count = serializers.SerializerMethodField()
    is_pinned = serializers.SerializerMethodField()
    is_muted = serializers.SerializerMethodField()
    participant_count = serializers.SerializerMethodField()
    participants_preview = serializers.SerializerMethodField()

    class Meta:
        model = ChatConversation
        fields = [
            'id',
            'type',
            'title',
            'display_title',
            'last_message_at',
            'last_message_preview',
            'is_archived',
            'unread_count',
            'is_pinned',
            'is_muted',
            'participant_count',
            'participants_preview',
            'created_at',
            'updated_at',
        ]

    def _get_my_membership(self, obj):
        membership_map = self.context.get('membership_map') or {}
        return membership_map.get(str(obj.id))

    def get_display_title(self, obj):
        if obj.type == 'GROUP':
            return obj.title or 'Group Channel'
        request = self.context.get('request')
        me_id = getattr(getattr(request, 'user', None), 'id', None)
        for p in obj.participants.all():
            if p.user_id != me_id:
                return _user_name(p.user)
        return obj.title or 'Direct Message'

    def get_unread_count(self, obj):
        unread_map = self.context.get('unread_map') or {}
        return unread_map.get(str(obj.id), 0)

    def get_is_pinned(self, obj):
        m = self._get_my_membership(obj)
        return bool(m.is_pinned) if m else False

    def get_is_muted(self, obj):
        m = self._get_my_membership(obj)
        return bool(m.is_muted) if m else False

    def get_participant_count(self, obj):
        return obj.participants.count()

    def get_participants_preview(self, obj):
        request = self.context.get('request')
        me_id = getattr(getattr(request, 'user', None), 'id', None)
        items = []
        for p in obj.participants.all()[:6]:
            items.append({
                'id': str(p.user_id),
                'name': _user_name(p.user),
                'user_type': str(getattr(p.user, 'user_type', '') or ''),
                'is_me': p.user_id == me_id,
                'role': p.role,
            })
        return items


class ChatConversationViewSet(viewsets.ViewSet):
    """
    REST ViewSet for In-App Messaging Conversations, Messages, Directory & Read Receipts.
    Mounted at /api/v1/helpdesk/chat/.
    """
    permission_classes = [IsAuthenticated]

    def _get_membership(self, user, conv_id, tenant_id):
        qs = ChatParticipant.objects.select_related('conversation').filter(
            conversation_id=conv_id,
            user=user,
        )
        if tenant_id:
            qs = qs.filter(conversation__institution_id=tenant_id)
        membership = qs.first()
        if not membership:
            raise PermissionDenied("Conversation not found or access denied.")
        return membership

    def _build_conversation_context(self, request, conversations):
        user = request.user
        conv_ids = [c.id for c in conversations]
        memberships = ChatParticipant.objects.filter(
            conversation_id__in=conv_ids, user=user
        )
        membership_map = {str(m.conversation_id): m for m in memberships}
        unread_map = {}
        for m in memberships:
            msg_qs = ChatMessage.objects.filter(
                conversation_id=m.conversation_id,
                is_deleted=False,
            ).exclude(sender=user)
            if m.last_read_at:
                msg_qs = msg_qs.filter(created_at__gt=m.last_read_at)
            unread_map[str(m.conversation_id)] = msg_qs.count()
        return {
            'request': request,
            'membership_map': membership_map,
            'unread_map': unread_map,
        }

    @action(detail=False, methods=['get', 'post'], url_path='conversations')
    def conversations(self, request):
        user = request.user
        tenant_id = get_scoped_tenant_id(request)
        if request.method == 'GET':
            qs = (
                ChatConversation.objects.filter(participants__user=user, is_archived=False)
                .prefetch_related('participants__user')
                .distinct()
            )
            if tenant_id:
                qs = qs.filter(institution_id=tenant_id)

            conv_type = (request.query_params.get('type') or '').strip().upper()
            if conv_type in ('DIRECT', 'GROUP'):
                qs = qs.filter(type=conv_type)

            search = (request.query_params.get('search') or '').strip()
            if search:
                qs = qs.filter(
                    Q(title__icontains=search)
                    | Q(last_message_preview__icontains=search)
                    | Q(participants__user__first_name__icontains=search)
                    | Q(participants__user__last_name__icontains=search)
                    | Q(participants__user__email__icontains=search)
                ).distinct()

            conv_list = list(qs[:100])
            ctx = self._build_conversation_context(request, conv_list)
            serializer = ChatConversationSerializer(conv_list, many=True, context=ctx)
            data = serializer.data

            unread_only = request.query_params.get('unread_only') == 'true'
            if unread_only:
                data = [item for item in data if item.get('unread_count', 0) > 0]

            # Sort pinned first, then most recent activity
            data.sort(
                key=lambda x: (
                    1 if x.get('is_pinned') else 0,
                    x.get('last_message_at') or x.get('updated_at') or '',
                ),
                reverse=True,
            )
            return Response(data)

        # POST: create new DM (deduplicated) or Group Channel
        institution = resolve_request_institution(request)
        if not institution:
            raise ValidationError("No active institution context found.")

        conv_type = str(request.data.get('type') or 'DIRECT').strip().upper()
        if conv_type not in ('DIRECT', 'GROUP'):
            raise ValidationError({'type': 'Conversation type must be DIRECT or GROUP.'})

        raw_member_ids = request.data.get('member_ids') or []
        member_ids = [str(mid).strip() for mid in raw_member_ids if str(mid).strip() and str(mid).strip() != str(user.id)]
        if not member_ids:
            raise ValidationError({'member_ids': 'Select at least one member to start a conversation.'})

        members = list(
            User.objects.filter(
                id__in=member_ids,
                institution_id=institution.id,
                is_active=True,
            )
        )
        if not members:
            raise ValidationError({'member_ids': 'No valid institution members found.'})

        if conv_type == 'DIRECT':
            target_user = members[0]
            existing = (
                ChatConversation.objects.filter(
                    institution=institution,
                    type='DIRECT',
                    participants__user=user,
                )
                .filter(participants__user=target_user)
                .annotate(p_count=Count('participants'))
                .filter(p_count=2)
                .prefetch_related('participants__user')
                .first()
            )
            if existing:
                ctx = self._build_conversation_context(request, [existing])
                return Response(ChatConversationSerializer(existing, context=ctx).data)

            conv = ChatConversation.objects.create(
                institution=institution,
                type='DIRECT',
                created_by=user,
                last_message_at=timezone.now(),
            )
            ChatParticipant.objects.create(conversation=conv, user=user, role='ADMIN', last_read_at=timezone.now())
            ChatParticipant.objects.create(conversation=conv, user=target_user, role='MEMBER')
        else:
            title = str(request.data.get('title') or '').strip()
            if not title:
                raise ValidationError({'title': 'Group name is required.'})
            conv = ChatConversation.objects.create(
                institution=institution,
                type='GROUP',
                title=title[:160],
                created_by=user,
                last_message_at=timezone.now(),
            )
            ChatParticipant.objects.create(conversation=conv, user=user, role='ADMIN', last_read_at=timezone.now())
            for m in members:
                ChatParticipant.objects.get_or_create(conversation=conv, user=m, defaults={'role': 'MEMBER'})

        conv = ChatConversation.objects.prefetch_related('participants__user').get(id=conv.id)
        ctx = self._build_conversation_context(request, [conv])
        return Response(ChatConversationSerializer(conv, context=ctx).data, status=status.HTTP_201_CREATED)

    @action(detail=False, methods=['get', 'post'], url_path=r'conversations/(?P<conv_id>[^/.]+)/messages')
    def messages(self, request, conv_id=None):
        tenant_id = get_scoped_tenant_id(request)
        membership = self._get_membership(request.user, conv_id, tenant_id)
        conv = membership.conversation

        if request.method == 'GET':
            qs = conv.messages.select_related('sender', 'reply_to__sender').order_by('created_at')
            after_raw = (request.query_params.get('after') or '').strip()
            if after_raw:
                dt = parse_datetime(after_raw)
                if dt:
                    qs = qs.filter(created_at__gt=dt)
            limit = min(max(int(request.query_params.get('limit') or 100), 1), 200)
            items = list(qs[:limit])
            return Response(ChatMessageSerializer(items, many=True, context={'request': request}).data)

        # POST: Send message (idempotent on client_temp_id)
        body = str(request.data.get('body') or '').strip()
        if not body:
            raise ValidationError({'body': 'Message text cannot be empty.'})

        client_temp_id = (str(request.data.get('client_temp_id') or '').strip() or None)
        if client_temp_id:
            existing = ChatMessage.objects.filter(client_temp_id=client_temp_id, conversation=conv).first()
            if existing:
                return Response(ChatMessageSerializer(existing, context={'request': request}).data)

        reply_to = None
        reply_to_id = request.data.get('reply_to')
        if reply_to_id:
            reply_to = ChatMessage.objects.filter(id=reply_to_id, conversation=conv).first()

        msg = ChatMessage.objects.create(
            conversation=conv,
            sender=request.user,
            reply_to=reply_to,
            body=body,
            client_temp_id=client_temp_id,
        )
        now = msg.created_at or timezone.now()
        conv.last_message_at = now
        conv.last_message_preview = body[:200]
        conv.save(update_fields=['last_message_at', 'last_message_preview', 'updated_at'])

        membership.last_read_at = now
        membership.save(update_fields=['last_read_at'])

        return Response(
            ChatMessageSerializer(msg, context={'request': request}).data,
            status=status.HTTP_201_CREATED,
        )

    @action(detail=False, methods=['post'], url_path=r'conversations/(?P<conv_id>[^/.]+)/read')
    def mark_read(self, request, conv_id=None):
        tenant_id = get_scoped_tenant_id(request)
        membership = self._get_membership(request.user, conv_id, tenant_id)
        membership.last_read_at = timezone.now()
        membership.save(update_fields=['last_read_at'])
        return Response({'ok': True, 'last_read_at': membership.last_read_at})

    @action(detail=False, methods=['post'], url_path=r'conversations/(?P<conv_id>[^/.]+)/toggle-pin')
    def toggle_pin(self, request, conv_id=None):
        tenant_id = get_scoped_tenant_id(request)
        membership = self._get_membership(request.user, conv_id, tenant_id)
        membership.is_pinned = not membership.is_pinned
        membership.save(update_fields=['is_pinned'])
        return Response({'ok': True, 'is_pinned': membership.is_pinned})

    @action(detail=False, methods=['get'], url_path='directory')
    def directory(self, request):
        tenant_id = get_scoped_tenant_id(request)
        if not tenant_id:
            return Response([])
        qs = (
            User.objects.filter(institution_id=tenant_id, is_active=True)
            .exclude(id=request.user.id)
            .exclude(user_type__in=['STUDENT', 'GUARDIAN', 'PARENT'])
            .order_by('first_name', 'email')[:150]
        )
        return Response([
            {
                'id': str(u.id),
                'name': _user_name(u),
                'user_type': str(getattr(u, 'user_type', '') or ''),
                'email': str(getattr(u, 'email', '') or ''),
            }
            for u in qs
        ])

    @action(detail=False, methods=['get'], url_path='unread-summary')
    def unread_summary(self, request):
        tenant_id = get_scoped_tenant_id(request)
        memberships = ChatParticipant.objects.filter(
            user=request.user, conversation__is_archived=False
        )
        if tenant_id:
            memberships = memberships.filter(conversation__institution_id=tenant_id)
        total_unread = 0
        unread_convs = 0
        for m in memberships:
            q = ChatMessage.objects.filter(conversation_id=m.conversation_id, is_deleted=False).exclude(sender=request.user)
            if m.last_read_at:
                q = q.filter(created_at__gt=m.last_read_at)
            c = q.count()
            if c > 0:
                total_unread += c
                unread_convs += 1
        return Response({'total_unread': total_unread, 'unread_conversations': unread_convs})
