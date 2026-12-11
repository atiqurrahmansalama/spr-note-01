"""
Guardian Management Module Routing Table.
"""
from django.urls import path, include
from rest_framework.routers import SimpleRouter

from .views import GuardianProfileViewSet

router = SimpleRouter()
router.register(r'', GuardianProfileViewSet, basename='guardian-profiles')

urlpatterns = [
    path('', include(router.urls)),
]
