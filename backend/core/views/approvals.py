from django.db.models import Q
from rest_framework import status, viewsets
from rest_framework.decorators import action
from rest_framework.exceptions import PermissionDenied
from rest_framework.parsers import FormParser, MultiPartParser
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response

from core.models import AcademicInstitution, ApprovalAttachment, ApprovalRequest
from core.permissions import HasSectionAccess, IsAdminUserRole
from core.serializers.approvals import (
    ApprovalAttachmentSerializer,
    ApprovalDecisionSerializer,
    ApprovalRequestDetailSerializer,
    ApprovalRequestListSerializer,
)
from core.services import get_scoped_tenant_id
from core.services.approval_engine import ApprovalService


class ApprovalRequestViewSet(viewsets.ReadOnlyModelViewSet):
    """
    Enterprise Unified Approval Request ViewSet
    Handles queue listings, filtering, domain summaries, and approve/reject actions.
    """

    permission_classes = [IsAuthenticated, IsAdminUserRole, HasSectionAccess]
    required_section_key = "staff_management"

    def get_permissions(self):
        if self.action == "upload_attachment":
            return [IsAuthenticated()]
        if self.action in ("retrieve", "update_application"):
            return [IsAuthenticated(), IsAdminUserRole()]
        return super().get_permissions()

    def _assert_domain_section_access(self, request, obj):
        target_key = "student_admission" if getattr(obj, "domain", "") == "STUDENT_ADMISSION" else "staff_management"
        checker = HasSectionAccess()
        self.required_section_key = target_key
        if not checker.has_permission(request, self):
            raise PermissionDenied(f"Missing required section permission: {target_key}")

    def retrieve(self, request, *args, **kwargs):
        instance = self.get_object()
        self._assert_domain_section_access(request, instance)
        serializer = self.get_serializer(instance)
        return Response(serializer.data)

    def get_serializer_class(self):
        if self.action == "retrieve":
            return ApprovalRequestDetailSerializer
        return ApprovalRequestListSerializer

    def get_queryset(self):
        user = self.request.user
        if not user or not user.is_authenticated:
            return ApprovalRequest.objects.none()

        qs = ApprovalRequest.objects.select_related(
            "institution", "submitted_by", "reviewed_by"
        ).prefetch_related("action_logs")

        tenant_id = get_scoped_tenant_id(self.request)
        if tenant_id:
            qs = qs.filter(institution_id=tenant_id)
        elif not (user.is_superuser or getattr(user, "user_type", "").upper() == "SUPER_ADMIN"):
            target_inst_id = user.institution_id
            if not target_inst_id and hasattr(user, "staff_profile") and user.staff_profile:
                target_inst_id = user.staff_profile.institution_id
            if not target_inst_id:
                return ApprovalRequest.objects.none()
            qs = qs.filter(institution_id=target_inst_id)

        # Filters
        domain = self.request.query_params.get("domain")
        if domain and domain != "ALL":
            qs = qs.filter(domain=domain)

        status_param = self.request.query_params.get("status")
        if status_param and status_param != "ALL":
            statuses = [s.strip() for s in status_param.split(",") if s.strip()]
            if len(statuses) == 1:
                qs = qs.filter(status=statuses[0])
            elif statuses:
                qs = qs.filter(status__in=statuses)

        search = self.request.query_params.get("search", "").strip()
        if search:
            qs = qs.filter(
                Q(applicant_name__icontains=search)
                | Q(email__icontains=search)
                | Q(phone_number__icontains=search)
                | Q(tracking_code__icontains=search)
            )

        return qs.order_by("-created_at")

    def _resolve_institution(self) -> AcademicInstitution:
        tenant_id = get_scoped_tenant_id(self.request)
        if tenant_id:
            inst = AcademicInstitution.objects.filter(id=tenant_id).first()
            if inst:
                return inst
        if self.request.user.institution:
            return self.request.user.institution
        return AcademicInstitution.objects.first()

    @action(detail=False, methods=["get"], url_path="summary")
    def summary(self, request):
        """Returns pending review counts aggregated by domain."""
        inst = self._resolve_institution()
        if not inst:
            return Response({"total_pending": 0, "by_domain": {}})
        counts = ApprovalService.get_summary_counts(inst)
        return Response(counts)

    @action(detail=True, methods=["post"], url_path="approve")
    def approve(self, request, pk=None):
        """Approve an individual request with optional overrides and remarks."""
        serializer = ApprovalDecisionSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        result = ApprovalService.approve_request(
            approval_request_id=pk,
            reviewer=request.user,
            overrides=serializer.validated_data.get("overrides"),
            admin_remarks=serializer.validated_data.get("admin_remarks", ""),
            effective_date=serializer.validated_data.get("effective_date"),
        )
        return Response(result, status=status.HTTP_200_OK)

    @action(detail=True, methods=["post"], url_path="reject")
    def reject(self, request, pk=None):
        """Reject an individual request with reason and remarks."""
        serializer = ApprovalDecisionSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        result = ApprovalService.reject_request(
            approval_request_id=pk,
            reviewer=request.user,
            reason=serializer.validated_data.get("rejection_reason", ""),
            admin_remarks=serializer.validated_data.get("admin_remarks", ""),
        )
        return Response(result, status=status.HTTP_200_OK)

    @action(
        detail=True,
        methods=["post"],
        url_path="upload-attachment",
        parser_classes=[MultiPartParser, FormParser],
    )
    def upload_attachment(self, request, pk=None):
        """
        Allows the submitting applicant or an authorized institution reviewer to attach
        a student photo or supporting document directly to a pending ApprovalRequest.
        """
        req = ApprovalRequest.objects.filter(pk=pk).select_related("institution", "submitted_by").first()
        if not req:
            return Response({"error": "Approval request not found."}, status=status.HTTP_404_NOT_FOUND)

        user = request.user
        is_owner = bool(req.submitted_by_id and req.submitted_by_id == user.id)
        is_admin = bool(user.is_superuser or getattr(user, "user_type", "").upper() == "SUPER_ADMIN")
        tenant_id = get_scoped_tenant_id(request)
        same_tenant_staff = bool(
            getattr(user, "is_staff", False)
            and (str(tenant_id) == str(req.institution_id) or str(getattr(user, "institution_id", "")) == str(req.institution_id))
        )

        if not (is_owner or is_admin or same_tenant_staff):
            raise PermissionDenied("You do not have permission to attach files to this application.")

        uploaded_file = request.FILES.get("file") or request.FILES.get("photo")
        if not uploaded_file:
            return Response({"error": "No file was uploaded."}, status=status.HTTP_400_BAD_REQUEST)

        attachment_kind = str(request.data.get("attachment_kind") or ("PHOTO" if "photo" in request.FILES else "DOCUMENT")).upper()
        if attachment_kind not in ("PHOTO", "DOCUMENT"):
            attachment_kind = "DOCUMENT"

        doc_type = str(request.data.get("doc_type") or "OTHER")[:64]
        title = str(request.data.get("title") or uploaded_file.name or "")[:255]

        attachment = ApprovalAttachment.objects.create(
            approval_request=req,
            attachment_kind=attachment_kind,
            doc_type=doc_type,
            title=title,
            file=uploaded_file,
            uploaded_by=user,
        )

        serialized = ApprovalAttachmentSerializer(attachment, context={"request": request}).data
        meta = dict(req.summary_meta or {})
        if attachment_kind == "PHOTO":
            meta["photo_url"] = serialized.get("file_url") or ""
        meta["attachments_count"] = req.attachments.count()
        req.summary_meta = meta
        req.save(update_fields=["summary_meta", "updated_at"])

        return Response(serialized, status=status.HTTP_201_CREATED)

    @action(detail=True, methods=["patch"], url_path="update-application")
    def update_application(self, request, pk=None):
        """Updates an unprovisioned Admission / Onboarding ApprovalRequest from the full edit form."""
        req = self.get_queryset().filter(pk=pk).first()
        if not req:
            return Response({"error": "Approval request not found."}, status=status.HTTP_404_NOT_FOUND)

        self._assert_domain_section_access(request, req)

        from core.views.students import _build_admission_approval_payload

        if req.domain == "STUDENT_ADMISSION":
            incoming_data = dict(request.data or {})
            if not str(incoming_data.get("student_id_card_number") or "").strip():
                existing_reg = str((req.payload or {}).get("student_id_card_number") or "").strip()
                if existing_reg:
                    incoming_data["student_id_card_number"] = existing_reg
            normalized_payload = _build_admission_approval_payload(
                incoming_data,
                inst=req.institution,
                source_mode=req.source_mode or "ADMIN_WIZARD",
            )
        else:
            normalized_payload = dict(request.data or {})

        resubmit_flag = bool(request.data.get("resubmit", True))
        result = ApprovalService.update_application_payload(
            approval_request_id=req.id,
            editor=request.user,
            payload=normalized_payload,
            resubmit=resubmit_flag,
        )
        return Response(result, status=status.HTTP_200_OK)


