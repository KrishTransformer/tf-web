import { useEffect, useState } from "react";
import Onboarding from './Onboarding';
import { Navigate, Outlet, useLocation } from "react-router-dom";
import { clearAuthTokens, getIdToken } from "../../api/authToken";
import { getApi } from "../../api";
import { COMMON_SERVICE } from "../../constants/CommonConstants";
import { subscriptionVoltage } from "../../utils/designAccess";

export function accessMessage(access) {
  switch (access.subscriptionStatus) {
    case "GRACE_PERIOD": return `Subscription expired. ${access.graceDaysRemaining} grace day(s) left. Contact your administrator to renew.`;
    case "EXPIRED": return "Subscription expired. Contact your administrator to renew.";
    case "PENDING": return `Your subscription starts on ${access.startDate}.`;
    case "ACTIVE": return `${access.organization} · ${access.plan} · Active through ${access.endDate}`;
    default: return "";
  }
}

export default function PrivateRoutes() {
  const { pathname } = useLocation();
  const [access, setAccess] = useState(null);
  const [error, setError] = useState("");
  const signedIn = Boolean(getIdToken());
  useEffect(() => {
    if (!signedIn) return;
    let live = true;
    let busy = false;
    async function check() {
      if (busy) return;
      busy = true;
      try {
        const { data } = await getApi("/auth/access", COMMON_SERVICE);
        if (live) {
          setAccess(data);
          setError("");
        }
      } catch (e) {
        if (live) {
          setAccess(null);
          setError(e.response?.status === 403 ? "Access denied. Contact your administrator." : "Could not verify access. Please retry.");
        }
      } finally { busy = false; }
    }
    check();
    const timer = setInterval(check, 60000);
    window.addEventListener("focus", check);
    window.addEventListener("access-denied", check);
    return () => {
      live = false;
      clearInterval(timer);
      window.removeEventListener("focus", check);
      window.removeEventListener("access-denied", check);
    };
  }, [signedIn]);

  if (!signedIn) return <Navigate to="/" replace />;
  const admin = access?.role === "ADMIN" && access?.productAllowed === true;
  const route = pathname.toLowerCase().replace(/\/+$/, "");
  if (access && !admin && ["/signup", "/users"].includes(route)) return <Navigate to="/home" replace />;
  if (access?.accessLevel === "ONBOARDING_REQUIRED") {
    return <Onboarding key={access.accountStatus} access={access} onAccess={setAccess} />;
  }
  if (!access || access.productAllowed !== true) {
    if (access && route !== "/home") return <Navigate to="/home" replace />;
    return <main className="container py-5">
      <h2>{access ? "Subscription dashboard" : "Account access"}</h2>
      <p role="status">{error || (access ? accessMessage(access) : "Checking access…")}</p>
      {(access || error) && <>
        <button className="btn btn-primary me-2" onClick={() => window.location.reload()}>Retry</button>
        <button className="btn btn-outline-secondary" onClick={() => { clearAuthTokens(); window.location.assign("/"); }}>Sign out</button>
      </>}
    </main>;
  }
  const multiWindingAllowed = admin && access.multiWindingAllowed !== false;
  const multiReport = /^\/(files|core|fabrication)\//.test(route)
    && sessionStorage.getItem("newDesignType") === "multi";
  if (!multiWindingAllowed && (route.startsWith("/multiwindings/") || multiReport)) {
    return <Navigate to="/home" replace />;
  }
  const unlimitedVoltage = access.role === "CUSTOMER" && access.unlimitedVoltage === true;
  const maxVoltage = unlimitedVoltage ? null : subscriptionVoltage(access);
  const limitText = unlimitedVoltage ? " · Unlimited 2WDG voltage" : maxVoltage ? ` · LV and HV limit ${maxVoltage.toLocaleString("en-IN")} V` : "";
  return <>
    {!admin && <div role="status" className={access.accessLevel === "GRACE_ACCESS" ? "bg-warning p-2 text-center" : "bg-light p-2 text-center"}>{accessMessage(access)}{limitText}</div>}
    <Outlet context={{ admin, maxVoltage, unlimitedVoltage, multiWindingAllowed }} />
  </>;
}
