import React, { useState, useEffect } from "react";
import { useSearchParams, useNavigate } from "react-router-dom";
import { useToast } from "../../context/ToastContext";
import { useAuth } from "../../context/AuthContext";
import { fetchWithAuth } from "../../utils/authService";
import { auth as authStore } from "../../utils/localStore";
import { API_BASE_URL } from "../../config/api";
import { AlertTriangleIcon, SpinnerIcon } from "../../components/ui/Icons";
import { InviteDetails } from "./types";

export default function JoinWithInviteView(): React.JSX.Element {
  const { showToast } = useToast();
  const { saveTokens } = useAuth();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const [token, setToken] = useState<string>("");
  const [inviteDetails, setInviteDetails] = useState<InviteDetails | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [errorMsg, setErrorMsg] = useState<string>("");
  const [claiming, setClaiming] = useState<boolean>(false);

  const isLoggedIn = authStore.isLoggedIn();

  const verifyToken = async (t: string): Promise<void> => {
    setLoading(true);
    setErrorMsg("");
    try {
      const targetUrl = API_BASE_URL ? `${API_BASE_URL}/api/v1/invites/verify/?token=${t}` : `/api/v1/invites/verify/?token=${t}`;
      const res = await fetch(targetUrl);
      if (res.ok) {
        const data: InviteDetails = await res.json();
        setInviteDetails(data);
      } else {
        let reason = "This invitation is invalid, expired, or has been revoked.";
        try {
          const errData = await res.json();
          if (errData && errData.error) {
            reason = errData.error;
          }
        } catch {
          // JSON parsing failed
        }
        setErrorMsg(reason);
        sessionStorage.removeItem("pending_invite_token");
      }
    } catch {
      setErrorMsg("Failed to connect to the verification server.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    // 1. Resolve token from URL or sessionStorage
    let resolvedToken = searchParams.get("token");
    if (resolvedToken) {
      sessionStorage.setItem("pending_invite_token", resolvedToken);
    } else {
      resolvedToken = sessionStorage.getItem("pending_invite_token") || "";
    }
    setToken(resolvedToken);

    if (!resolvedToken) {
      setErrorMsg("No invitation token found. Please check your onboarding link or QR code.");
      setLoading(false);
      return;
    }

    verifyToken(resolvedToken);
  }, [searchParams]);

  const handleClaimDirectly = async (): Promise<void> => {
    setClaiming(true);
    try {
      const res = await fetchWithAuth("/api/v1/invites/claim/", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token }),
      });

      if (res.ok) {
        const data = await res.json();
        showToast(data.message || "Welcome onboard!", "success");
        sessionStorage.removeItem("pending_invite_token");
        window.dispatchEvent(new Event("spr_auth_updated"));
        navigate("/dashboard");
      } else {
        const errData = await res.json();
        if (errData.role === "SUPER_ADMIN") {
          showToast(errData.message, "info");
          sessionStorage.removeItem("pending_invite_token");
          navigate("/dashboard");
        } else {
          showToast(errData.error || "Failed to claim invitation.", "error");
        }
      }
    } catch {
      showToast("Network error.", "error");
    } finally {
      setClaiming(false);
    }
  };

  const handleClaimGuestDemo = async (): Promise<void> => {
    setClaiming(true);
    try {
      const targetUrl = API_BASE_URL ? `${API_BASE_URL}/api/v1/invites/demo-claim/` : "/api/v1/invites/demo-claim/";
      const res = await fetch(targetUrl, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.access) {
        saveTokens(data);
        sessionStorage.removeItem("pending_invite_token");
        showToast(data.message || "Entered Read-Only Demo Sandbox", "info");
        navigate("/dashboard", { replace: true });
      } else {
        showToast(data.error || "Failed to enter demo sandbox.", "error");
      }
    } catch {
      showToast("Network error.", "error");
    } finally {
      setClaiming(false);
    }
  };

  const handleGoToLogin = (): void => {
    navigate("/login");
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-zinc-950 px-4 py-12 font-sans select-none text-zinc-100">
      <div className="w-full max-w-md bg-zinc-900 border border-zinc-800 rounded-3xl shadow-2xl p-8 space-y-6 text-center">
        <div className="flex justify-center">
          <div className="w-16 h-16 rounded-2xl bg-sky-500/10 border border-sky-500/20 flex items-center justify-center text-sm font-bold tracking-tight text-sky-400">
            TaleemOS
          </div>
        </div>

        {loading ? (
          <div className="space-y-4 animate-pulse">
            <div className="h-6 w-3/4 bg-zinc-800 rounded mx-auto" />
            <div className="h-4 w-1/2 bg-zinc-800 rounded mx-auto" />
            <div className="h-24 bg-zinc-800 rounded-2xl" />
          </div>
        ) : errorMsg ? (
          <div className="space-y-6">
            <div className="w-16 h-16 rounded-full bg-rose-500/10 border border-rose-500/20 text-rose-500 mx-auto flex items-center justify-center">
              <AlertTriangleIcon className="w-8 h-8" />
            </div>
            <h2 className="text-xl font-bold">Invitation Invalid</h2>
            <p className="text-sm text-zinc-400">{errorMsg}</p>
            <button
              onClick={() => navigate("/login")}
              className="w-full py-3 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-white font-semibold transition-all cursor-pointer"
            >
              Go to Sign In
            </button>
          </div>
        ) : (
          <div className="space-y-6">
            <div className="space-y-2">
              <h2 className="text-2xl font-bold tracking-tight">You are Invited!</h2>
              <p className="text-sm text-zinc-400">
                You have been invited by <span className="font-semibold text-zinc-200">{inviteDetails?.inviter_name}</span> to join the platform.
              </p>
            </div>

            <div className="p-6 bg-zinc-950 border border-zinc-800 rounded-2xl space-y-3">
              <div className="text-xs font-semibold text-zinc-500 uppercase tracking-wider">
                {inviteDetails?.is_demo_guest ? "Read-Only Demo Preview" : "Target Assignment"}
              </div>
              <div className="text-lg font-bold text-sky-400 uppercase tracking-wide">
                {inviteDetails?.target_role_name}
              </div>
              {inviteDetails?.institution_name && (
                <div className="text-xs font-medium text-zinc-300">{inviteDetails.institution_name}</div>
              )}
              <div className="text-xs text-zinc-500">{inviteDetails?.title}</div>
            </div>

            {inviteDetails?.is_demo_guest ? (
              <div className="space-y-3">
                <p className="text-xs text-zinc-400">
                  No account sign-up required. Preview the platform inside an isolated read-only demo academy.
                </p>
                <button
                  onClick={handleClaimGuestDemo}
                  disabled={claiming}
                  className="w-full py-3 rounded-xl font-bold text-sm bg-sky-600 hover:bg-sky-500 text-white transition-all cursor-pointer shadow-md disabled:opacity-50 flex items-center justify-center gap-2"
                >
                  {claiming && <SpinnerIcon className="w-4 h-4 text-white" />}
                  <span>
                    {claiming ? "Launching Demo Sandbox..." : `Enter Demo as ${inviteDetails?.target_role_name}`}
                  </span>
                </button>
              </div>
            ) : isLoggedIn ? (
              <div className="space-y-3">
                <button
                  onClick={handleClaimDirectly}
                  disabled={claiming}
                  className="w-full py-3 rounded-xl font-bold text-sm bg-sky-600 hover:bg-sky-500 text-white transition-all cursor-pointer shadow-md disabled:opacity-50 flex items-center justify-center gap-2"
                >
                  {claiming && <SpinnerIcon className="w-4 h-4 text-white" />}
                  <span>{claiming ? "Processing Onboarding..." : `Claim ${inviteDetails?.target_role_name} Assignment`}</span>
                </button>
                <p className="text-xs text-zinc-500">
                  Logged in as <span className="text-zinc-400">{authStore.getUser()?.phone_number}</span>
                </p>
              </div>
            ) : (
              <div className="space-y-4">
                <p className="text-xs text-zinc-400">
                  Please sign in or create an account to accept this invitation and claim your role.
                </p>
                <button
                  onClick={handleGoToLogin}
                  className="w-full py-3 rounded-xl font-bold text-sm bg-sky-600 hover:bg-sky-500 text-white transition-all cursor-pointer shadow-md"
                >
                  Sign In to Accept Invitation
                </button>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
